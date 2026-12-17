"""Publish the newest signed Firefox release to the native HTTPS update feed.

Only public release artifacts are read. Firefox itself verifies Mozilla's
cryptographic signature before installation; this publisher checks package
contents, identity, provenance, hashes and monotonic version changes.
"""
from pathlib import Path, PurePosixPath
from io import BytesIO
import argparse
import base64
import hashlib
import importlib.util
import json
import os
import re
import stat
import urllib.parse
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent.parent
CHANNEL = json.loads((ROOT / 'updates/channel.json').read_text(encoding='utf-8'))
ADDON_ID = CHANNEL['addon_id']
REPOSITORY = CHANNEL['repository']
UPDATE_URL = CHANNEL['update_url']
MAX_PACKAGE = 10_000_000
SIGNATURE_FILES = {'META-INF/cose.manifest', 'META-INF/cose.sig',
                   'META-INF/manifest.mf', 'META-INF/mozilla.sf', 'META-INF/mozilla.rsa'}
spec = importlib.util.spec_from_file_location('public_guard', ROOT / 'scripts/check-public-package.py')
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


def json_bytes(data):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError('Duplicate JSON key')
            result[key] = value
        return result
    return json.loads(data, object_pairs_hook=unique)


def version_tuple(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{1,5}(?:\.\d{1,5}){1,3}', value):
        raise ValueError('Invalid stable version')
    parts = tuple(map(int, value.split('.')))
    return parts + (0,) * (4 - len(parts))


def asset_url(version, name):
    version_tuple(version)
    return f'https://github.com/{REPOSITORY}/releases/download/v{version}/{name}'


def assets_for(release):
    if release.get('draft') is not False or release.get('prerelease') is not False:
        return None
    tag = release.get('tag_name', '')
    if not tag.startswith('v'):
        return None
    version = tag[1:]
    try:
        if version_tuple(version) < version_tuple(CHANNEL['minimum_version']):
            return None
    except ValueError:
        return None
    names = [f'wupage-codex-{version}-firefox-signed.xpi',
             f'wupage-codex-{version}-firefox.zip', 'PUBLICATION-CHECK.json']
    selected = []
    for name in names:
        found = [a for a in release.get('assets', []) if a.get('name') == name]
        if not found:
            return None  # ZIP releases are not offered until signing is finished.
        if len(found) != 1:
            raise ValueError('Duplicate release asset')
        asset = found[0]
        if (asset.get('browser_download_url') != asset_url(version, name)
                or not 0 < asset.get('size', 0) < MAX_PACKAGE):
            raise ValueError('Unexpected update asset source or size')
        selected.append(asset)
    return version, selected


def package_files(data):
    if not 0 < len(data) < MAX_PACKAGE:
        raise ValueError('Package exceeds size limit')
    with zipfile.ZipFile(BytesIO(data)) as archive:
        entries = archive.infolist()
        if (len(entries) > 200 or len({i.filename for i in entries}) != len(entries)
                or sum(i.file_size for i in entries) > 100_000_000):
            raise ValueError('Invalid archive entries or expanded size')
        result = {}
        for entry in entries:
            name = PurePosixPath(entry.filename)
            if (name.is_absolute() or '..' in name.parts or '\\' in entry.filename
                    or stat.S_ISLNK(entry.external_attr >> 16)):
                raise ValueError('Unsafe archive path')
            value = archive.read(entry)
            if guard.check_bytes(entry.filename, value):
                raise ValueError('Package failed privacy checks')
            result[entry.filename] = value
        if [n for n in result if PurePosixPath(n).name.lower() == 'manifest.json'] != ['manifest.json']:
            raise ValueError('Expected one root manifest')
        return result


def validate_package_contents(signed, unsigned, version):
    """Validate structure and original build bytes, not the signature chain."""
    before, after = package_files(unsigned), package_files(signed)
    if set(after) - set(before) != SIGNATURE_FILES or not set(before) <= set(after):
        raise ValueError('Signed package has unexpected files')
    manifest = json_bytes(after['manifest.json'])
    if manifest != json_bytes(before['manifest.json']):
        raise ValueError('Signed manifest differs from the published build')
    if any(before[n] != after[n] for n in before if n != 'manifest.json'):
        raise ValueError('Signed runtime differs from the published build')
    gecko = manifest.get('browser_specific_settings', {}).get('gecko', {})
    if (manifest.get('version') != version or gecko.get('id') != ADDON_ID
            or gecko.get('update_url') != UPDATE_URL):
        raise ValueError('Update identity, version or feed URL mismatch')
    minimum = gecko.get('strict_min_version')
    if version_tuple(minimum) < version_tuple('154.0'):
        raise ValueError('Unexpected Firefox compatibility')
    compatibility = {'strict_min_version': minimum}
    if gecko.get('strict_max_version'):
        compatibility['strict_max_version'] = gecko['strict_max_version']
    return {'version': version,
            'update_link': asset_url(version, f'wupage-codex-{version}-firefox-signed.xpi'),
            'update_hash': 'sha256:' + hashlib.sha256(signed).hexdigest(),
            'update_info_url': f'https://github.com/{REPOSITORY}/releases/tag/v{version}',
            'applications': {'gecko': compatibility}}


def current_update(feed):
    if set(feed) != {'addons'} or set(feed['addons']) != {ADDON_ID}:
        raise ValueError('Unexpected feed identity')
    updates = feed['addons'][ADDON_ID].get('updates')
    if not isinstance(updates, list) or len(updates) > 1:
        raise ValueError('Expected a latest-version-only feed')
    if not updates:
        return None
    entry = updates[0]
    version_tuple(entry['version'])
    if (entry.get('update_link') != asset_url(entry['version'], f'wupage-codex-{entry["version"]}-firefox-signed.xpi')
            or not re.fullmatch(r'sha256:[0-9a-f]{64}', entry.get('update_hash', ''))):
        raise ValueError('Invalid existing update entry')
    return entry


def advance_feed(feed, entry):
    previous = current_update(feed)
    if previous:
        comparison = (version_tuple(entry['version']) > version_tuple(previous['version'])) - (version_tuple(entry['version']) < version_tuple(previous['version']))
        if comparison < 0:
            raise ValueError('Refusing an update downgrade')
        if comparison == 0:
            if entry['update_hash'] != previous['update_hash'] or entry['update_link'] != previous['update_link']:
                raise ValueError('Refusing to replace an existing version with different bytes')
            return feed
    return {'addons': {ADDON_ID: {'updates': [entry]}}}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class GitHub:
    def __init__(self, token=None):
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect)

    def api(self, path, payload=None):
        url = f'https://api.github.com/repos/{REPOSITORY}/{path}'
        headers = {'User-Agent': 'WuPage-Firefox-Updates', 'Accept': 'application/vnd.github+json',
                   'X-GitHub-Api-Version': '2022-11-28'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        data = None if payload is None else json.dumps(payload).encode()
        if data:
            headers['Content-Type'] = 'application/json'
        request = urllib.request.Request(url, data=data, headers=headers,
                                         method='GET' if payload is None else 'PUT')
        with self.opener.open(request, timeout=45) as response:
            return json_bytes(response.read(4_000_000))

    def download(self, asset):
        # Public downloads deliberately carry no Authorization header, including redirects.
        request = urllib.request.Request(asset['browser_download_url'], headers={'User-Agent': 'WuPage-Firefox-Updates'})
        with urllib.request.urlopen(request, timeout=45) as response:
            data = response.read(MAX_PACKAGE)
        if len(data) != asset['size'] or len(data) >= MAX_PACKAGE:
            raise ValueError('Release download size mismatch')
        digest = asset.get('digest')
        if digest and digest != 'sha256:' + hashlib.sha256(data).hexdigest():
            raise ValueError('Release download hash mismatch')
        return data


def publish(client, write=False):
    repository = os.environ.get('GITHUB_REPOSITORY', REPOSITORY)
    if repository != REPOSITORY:
        raise ValueError('Configure the channel explicitly before running in another fork')
    encoded_path = urllib.parse.quote(CHANNEL['manifest_path'], safe='/')
    record = client.api(f'contents/{encoded_path}?ref={CHANNEL["branch"]}')
    feed = json_bytes(base64.b64decode(record['content']))
    previous = current_update(feed)
    releases = client.api('releases?per_page=50')
    candidates = [value for release in releases if (value := assets_for(release))]
    if not candidates:
        return {'changed': False, 'status': 'waiting-for-signed-release'}
    version, assets = max(candidates, key=lambda value: version_tuple(value[0]))
    if previous and version_tuple(version) < version_tuple(previous['version']):
        raise ValueError('Newest available signed release is older than the current feed')
    if previous and version_tuple(version) == version_tuple(previous['version']) and assets[0].get('digest'):
        if assets[0]['digest'] != previous['update_hash'] or assets[0]['browser_download_url'] != previous['update_link']:
            raise ValueError('Existing version was replaced with different bytes')
        return {'changed': False, 'version': version}
    signed, unsigned, publication = (client.download(asset) for asset in assets)
    report = json_bytes(publication)
    if (report.get('passed') is not True or report.get('version') != version
            or report.get('credentials_included') is not False
            or report.get('machine_configuration_included') is not False):
        raise ValueError('Invalid public package verification report')
    original = [p for p in report.get('packages', []) if p.get('file') == assets[1]['name']]
    if (len(original) != 1 or original[0].get('bytes') != len(unsigned)
            or original[0].get('sha256') != hashlib.sha256(unsigned).hexdigest()):
        raise ValueError('Original Firefox package does not match its publication report')
    entry = validate_package_contents(signed, unsigned, version)
    updated = advance_feed(feed, entry)
    if updated == feed:
        return {'changed': False, 'version': version}
    if write:
        if not client.token:
            raise ValueError('Publishing requires the workflow GITHUB_TOKEN')
        content = (json.dumps(updated, ensure_ascii=False, indent=2) + '\n').encode()
        identity = {'name': 'github-actions[bot]', 'email': '41898282+github-actions[bot]@users.noreply.github.com'}
        client.api(f'contents/{encoded_path}', {'message': f'Publish Firefox signed update v{version}',
                   'content': base64.b64encode(content).decode(), 'sha': record['sha'],
                   'branch': CHANNEL['branch'], 'author': identity, 'committer': identity})
    return {'changed': True, 'published': write, 'version': version, 'update_hash': entry['update_hash']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--publish', action='store_true', help='Atomically update the configured GitHub feed file')
    args = parser.parse_args()
    print(json.dumps(publish(GitHub(os.environ.get('GITHUB_TOKEN')), args.publish)))
