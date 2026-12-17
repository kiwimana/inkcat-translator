from pathlib import Path
from io import BytesIO
import base64
import copy
import hashlib
import importlib.util
import json
import unittest
from unittest.mock import patch
import warnings
import zipfile

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('firefox_updates', ROOT / 'scripts/publish-firefox-updates.py')
updates = importlib.util.module_from_spec(spec)
spec.loader.exec_module(updates)


def archive(files):
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as output:
        for name, content in files.items():
            output.writestr(name, content)
    return buffer.getvalue()


def fixture(version='1.18.1'):
    manifest = {'manifest_version': 3, 'name': 'Fixture', 'version': version,
                'browser_specific_settings': {'gecko': {'id': updates.ADDON_ID,
                    'update_url': updates.UPDATE_URL, 'strict_min_version': '154.0'}}}
    files = {'manifest.json': json.dumps(manifest), 'content.js': 'const fixture = true;'}
    unsigned = archive(files)
    signed_files = {**files, **{name: 'Structural test fixture, not a real signature' for name in updates.SIGNATURE_FILES}}
    signed = archive(signed_files)
    names = [f'wupage-codex-{version}-firefox-signed.xpi', f'wupage-codex-{version}-firefox.zip', 'PUBLICATION-CHECK.json']
    publication = json.dumps({'passed': True, 'version': version, 'credentials_included': False,
                             'machine_configuration_included': False, 'packages': [{
                                 'file': names[1], 'bytes': len(unsigned),
                                 'sha256': hashlib.sha256(unsigned).hexdigest()}]}).encode()
    payloads = dict(zip(names, [signed, unsigned, publication]))
    release = {'draft': False, 'prerelease': False, 'tag_name': 'v' + version,
               'assets': [{'name': name, 'size': len(data),
                           'browser_download_url': updates.asset_url(version, name),
                           'digest': 'sha256:' + hashlib.sha256(data).hexdigest()}
                          for name, data in payloads.items()]}
    return manifest, files, signed_files, payloads, release


def empty_feed():
    return {'addons': {updates.ADDON_ID: {'updates': []}}}


class Client:
    token = 'fixture'

    def __init__(self, feed, releases, payloads):
        self.feed, self.releases, self.payloads = feed, releases, payloads
        self.writes, self.downloads = [], []

    def api(self, path, payload=None):
        if payload is not None:
            self.writes.append((path, payload))
            return {}
        if path.startswith('contents/'):
            return {'content': base64.b64encode(json.dumps(self.feed).encode()).decode(), 'sha': 'expected-feed-sha'}
        return self.releases

    def download(self, asset):
        self.downloads.append(asset['name'])
        return self.payloads[asset['name']]


class FirefoxUpdatePublication(unittest.TestCase):
    def setUp(self):
        self.manifest, self.files, self.signed, self.payloads, self.release = fixture()

    def entry(self):
        return updates.validate_package_contents(self.payloads[self.release['assets'][0]['name']],
                                                  self.payloads[self.release['assets'][1]['name']], '1.18.1')

    def test_signature_structure_manifest_serialization_and_runtime_bytes(self):
        self.signed['manifest.json'] = json.dumps(self.manifest, indent=2)
        result = updates.validate_package_contents(archive(self.signed), archive(self.files), '1.18.1')
        self.assertEqual(result['update_link'], self.release['assets'][0]['browser_download_url'])
        self.assertTrue(result['update_hash'].startswith('sha256:'))
        self.assertEqual(result['applications']['gecko']['strict_min_version'], '154.0')

    def test_modified_runtime_is_rejected(self):
        self.signed['content.js'] = 'changed runtime'
        with self.assertRaisesRegex(ValueError, 'runtime'):
            updates.validate_package_contents(archive(self.signed), archive(self.files), '1.18.1')

    def test_changed_manifest_is_rejected(self):
        self.signed['manifest.json'] = json.dumps({**self.manifest, 'permissions': ['management']})
        with self.assertRaisesRegex(ValueError, 'manifest differs'):
            updates.validate_package_contents(archive(self.signed), archive(self.files), '1.18.1')

    def test_wrong_identity_feed_and_version_are_rejected(self):
        for field, value in [('id', 'different@example.invalid'), ('update_url', 'https://example.invalid/feed.json')]:
            with self.subTest(field=field):
                manifest = copy.deepcopy(self.manifest)
                manifest['browser_specific_settings']['gecko'][field] = value
                files = {**self.files, 'manifest.json': json.dumps(manifest)}
                signed = {**self.signed, 'manifest.json': json.dumps(manifest)}
                with self.assertRaisesRegex(ValueError, 'identity'):
                    updates.validate_package_contents(archive(signed), archive(files), '1.18.1')
        with self.assertRaisesRegex(ValueError, 'version'):
            updates.validate_package_contents(archive(self.signed), archive(self.files), '1.19.0')

    def test_unsigned_zip_and_unexpected_files_are_rejected(self):
        with self.assertRaises(ValueError):
            updates.validate_package_contents(archive(self.files), archive(self.files), '1.18.1')
        with self.assertRaises(ValueError):
            updates.validate_package_contents(archive({**self.signed, 'extra.js': 'extra'}), archive(self.files), '1.18.1')

    def test_private_configuration_and_unsafe_archive_paths_are_rejected(self):
        for name in ['bridge.config.json', '../file.js', 'nested/manifest.json']:
            with self.subTest(name=name), self.assertRaises(ValueError):
                updates.package_files(archive({**self.signed, name: '{}'}))

    def test_duplicate_archive_entries_and_json_keys_are_rejected(self):
        output = BytesIO()
        with warnings.catch_warnings(), zipfile.ZipFile(output, 'w') as zipped:
            warnings.simplefilter('ignore', UserWarning)
            zipped.writestr('manifest.json', '{}')
            zipped.writestr('manifest.json', '{}')
        with self.assertRaises(ValueError):
            updates.package_files(output.getvalue())
        with self.assertRaisesRegex(ValueError, 'Duplicate JSON'):
            updates.json_bytes('{"version":"1.18.1","version":"1.19.0"}')

    def test_unsigned_draft_prerelease_and_legacy_releases_wait_for_signing(self):
        for data in [{**self.release, 'draft': True}, {**self.release, 'prerelease': True},
                     {**self.release, 'assets': self.release['assets'][1:]},
                     {**self.release, 'tag_name': 'v1.17.2'}]:
            with self.subTest(data=data['tag_name']):
                self.assertIsNone(updates.assets_for(data))

    def test_foreign_downloads_and_oversized_assets_are_rejected(self):
        for field, value in [('browser_download_url', 'https://example.invalid/file.xpi'), ('size', updates.MAX_PACKAGE)]:
            release = copy.deepcopy(self.release)
            release['assets'][0][field] = value
            with self.assertRaises(ValueError):
                updates.assets_for(release)

    def test_advance_is_idempotent_and_never_replaces_or_downgrades(self):
        entry = self.entry()
        feed = updates.advance_feed(empty_feed(), entry)
        self.assertEqual(updates.advance_feed(feed, entry), feed)
        with self.assertRaisesRegex(ValueError, 'different bytes'):
            updates.advance_feed(feed, {**entry, 'update_hash': 'sha256:' + '0' * 64})
        with self.assertRaisesRegex(ValueError, 'downgrade'):
            updates.advance_feed(feed, {**entry, 'version': '1.17.2'})

    def test_only_a_verified_signed_release_is_atomically_published(self):
        client = Client(empty_feed(), [self.release], self.payloads)
        result = updates.publish(client, True)
        self.assertTrue(result['published'])
        self.assertEqual(len(client.writes), 1)
        path, payload = client.writes[0]
        self.assertEqual(path, 'contents/updates/firefox.json')
        self.assertEqual(payload['sha'], 'expected-feed-sha')
        self.assertEqual(payload['branch'], 'codex-firefox')
        self.assertTrue(payload['committer']['email'].endswith('@users.noreply.github.com'))
        feed = updates.json_bytes(base64.b64decode(payload['content']))
        self.assertEqual(feed['addons'][updates.ADDON_ID]['updates'][0], self.entry())

    def test_no_unsigned_update_and_no_redownload_for_an_unchanged_release(self):
        client = Client(empty_feed(), [{**self.release, 'assets': []}], self.payloads)
        self.assertEqual(updates.publish(client, True)['status'], 'waiting-for-signed-release')
        self.assertFalse(client.writes or client.downloads)
        client = Client(updates.advance_feed(empty_feed(), self.entry()), [self.release], self.payloads)
        self.assertFalse(updates.publish(client, True)['changed'])
        self.assertFalse(client.writes or client.downloads)

    def test_invalid_publication_report_does_not_change_the_feed(self):
        payloads = dict(self.payloads)
        payloads['PUBLICATION-CHECK.json'] = json.dumps({'passed': False}).encode()
        client = Client(empty_feed(), [self.release], payloads)
        with self.assertRaises(ValueError):
            updates.publish(client, True)
        self.assertFalse(client.writes)

    def test_publication_report_hash_must_match_the_original_package(self):
        payloads = dict(self.payloads)
        report = json.loads(payloads['PUBLICATION-CHECK.json'])
        report['packages'][0]['sha256'] = '0' * 64
        payloads['PUBLICATION-CHECK.json'] = json.dumps(report).encode()
        with self.assertRaisesRegex(ValueError, 'publication report'):
            updates.publish(Client(empty_feed(), [self.release], payloads), True)

    def test_credentials_are_not_forwarded_to_public_downloads(self):
        asset = self.release['assets'][0]
        data = self.payloads[asset['name']]
        requests = []
        def respond(request, timeout):
            requests.append(request)
            return BytesIO(data)
        with patch('urllib.request.urlopen', side_effect=respond):
            self.assertEqual(updates.GitHub('private-fixture-auth').download(asset), data)
        self.assertIsNone(requests[0].get_header('Authorization'))


if __name__ == '__main__':
    unittest.main()
