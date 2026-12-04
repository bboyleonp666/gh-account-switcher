"""Run against an unpacked extension and intercepted GitHub pages, never a real account."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest

from playwright.sync_api import expect, sync_playwright


EXTENSION = Path(__file__).resolve().parents[1] / 'extension'
EXT_ID = hashlib.sha256(str(EXTENSION).encode()).hexdigest()[:32].translate(
    str.maketrans('0123456789abcdef', 'abcdefghijklmnop'))
POPUP = f'chrome-extension://{EXT_ID}/popup.html'
RULES = {'defaultAccount': 'home', 'organizations': {'octo-labs': 'work'}}

# The display name of a different active account also reads "work". An expired
# session has the exact login. Neither is an eligible target.
PAGE = '''<!doctype html><meta name="user-login" content="personal">
<meta name="route-pattern" content="/:user_id/:repository">
<header><button data-login="personal" aria-label="Open user navigation menu">Profile</button></header>
<div role="heading" aria-label="personal" hidden><button id="switcher" aria-label="Account switcher"
 data-telemetry-action="global.user_menu.open_account_switcher">Switch account</button></div>
<ul role="menu" aria-labelledby="switcher" hidden>
<li role="menuitem" data-telemetry-action="global.user_menu.switch_account"><span data-component="ActionList.Item.Label">work-2</span><span>work</span></li>
<li role="menuitem"><span data-component="ActionList.Item.Label">work</span></li>
<li role="menuitem" data-telemetry-action="global.user_menu.switch_account"><span data-component="ActionList.Item.Label">WoRK</span><span>Person</span></li>
</ul><script>
let log = JSON.parse(sessionStorage.testEvents || '[]');
function record(event) { log.push(event); sessionStorage.testEvents = JSON.stringify(log); }
document.querySelector('button[data-login]').onclick = event => {
  record('profile'); event.target.ariaLabel = 'Close user navigation menu';
  setTimeout(() => document.querySelector('[role="heading"]').hidden = false, 30);
};
switcher.onclick = () => { record('switcher'); document.querySelector('ul').hidden = false; };
for (const item of document.querySelectorAll('li')) item.onclick = () => {
  record(item.textContent); location.reload();
};
</script>'''


class ExtensionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch_persistent_context(cls.temp.name, channel='chromium',
            headless=True, args=[f'--load-extension={EXTENSION}', f'--disable-extensions-except={EXTENSION}'])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.temp.cleanup()

    def setUp(self):
        self.popup = self.browser.new_page()
        self.popup.goto(POPUP)
        self.popup.evaluate('rules => chrome.storage.sync.set({ settings: rules })', RULES)
        self.page = self.browser.new_page()
        self.page.bring_to_front()

    def tearDown(self):
        self.page.close()
        self.popup.close()

    def fixture(self, url='https://github.com/Octo-Labs/widget/issues', html=PAGE):
        self.page.route('https://github.com/**', lambda route: route.fulfill(content_type='text/html', body=html))
        self.page.goto(url)

    def test_exact_active_account_then_reload_without_retry(self):
        self.fixture()
        self.page.wait_for_function('JSON.parse(sessionStorage.testEvents || "[]").length === 3')
        self.page.wait_for_load_state()
        self.page.wait_for_timeout(500)
        self.assertEqual(json.loads(self.page.evaluate('sessionStorage.testEvents')),
                         ['profile', 'switcher', 'WoRKPerson'])

    def test_special_routes_default_and_signed_out(self):
        self.fixture('https://github.com/another', PAGE.replace('/:user_id/:repository', '/:user_id(.:format)'))
        expect(self.page.get_by_text('Use @home for another')).to_be_visible()
        self.page.evaluate('''() => { history.pushState({}, '', '/settings/profile');
          document.querySelector('[name="route-pattern"]').content = '/settings/profile';
          document.dispatchEvent(new Event('turbo:load')); }''')
        expect(self.page.get_by_text('Use @home for GitHub')).to_be_visible()
        self.page.evaluate('''() => { history.pushState({}, '', '/Octo-Labs');
          document.querySelector('[name="user-login"]').content = '';
          document.querySelector('[name="route-pattern"]').content = '/:user_id(.:format)'; }''')
        expect(self.page.get_by_role('complementary')).to_have_count(0)
        self.page.evaluate('document.querySelector(\'[name="user-login"]\').content = "WORK"')
        expect(self.page.get_by_role('complementary')).to_have_count(0)
        self.page.evaluate('document.querySelector(\'[name="user-login"]\').content = "personal"')
        expect(self.page.get_by_text('Use @work for octo-labs')).to_be_visible()

    def test_profile_button_outside_header(self):
        html = PAGE.replace('<header>', '<div>').replace('</header>', '</div>')
        self.fixture(html=html)
        self.page.wait_for_timeout(500)
        self.assertEqual(json.loads(self.page.evaluate('sessionStorage.testEvents || "[]"')),
                         ['profile', 'switcher', 'WoRKPerson'])

    def test_ambiguous_login_is_not_clicked(self):
        html = PAGE.replace('>work-2<', '>work<')
        self.fixture(html=html)
        self.page.wait_for_function('!document.querySelector("ul").hidden')
        self.page.wait_for_timeout(550)
        self.assertEqual(json.loads(self.page.evaluate('sessionStorage.testEvents')), ['profile', 'switcher'])
        expect(self.page.get_by_text('Use @work for octo-labs')).to_be_visible()
        self.page.get_by_role('button', name='Dismiss suggestion').click()
        expect(self.page.get_by_role('complementary')).to_have_count(0)

    def test_popup_save_validation_removal_and_live_sync(self):
        self.fixture(html=PAGE.replace('<header>', '<div>').replace('</header>', '</div>'))
        expect(self.page.get_by_text('Use @work for octo-labs')).to_be_visible()
        self.popup.get_by_label('Default account').fill(' Other ')
        self.popup.get_by_role('button', name='Add rule').click()
        self.popup.get_by_label('Organization', exact=True).last.fill('OCTO-LABS')
        self.popup.get_by_label('Account', exact=True).last.fill('New')
        self.popup.get_by_role('button', name='Save rules').click()
        expect(self.popup.get_by_role('status')).to_contain_text('already has a rule')
        self.assertEqual(self.popup.evaluate("async () => (await chrome.storage.sync.get('settings')).settings"), RULES)
        self.popup.get_by_role('button', name='Remove rule').first.click()
        self.popup.get_by_role('button', name='Save rules').click()
        expect(self.popup.get_by_role('status')).to_have_text('Rules saved')
        expect(self.page.get_by_text('Use @new for octo-labs')).to_be_visible()
        self.popup.reload()
        expect(self.popup.get_by_label('Account', exact=True)).to_have_value('new')
        self.popup.get_by_role('button', name='Remove rule').click()
        self.popup.get_by_role('button', name='Save rules').click()
        expect(self.page.get_by_text('Use @other for octo-labs')).to_be_visible()
        self.popup.get_by_label('Default account').fill('')
        self.popup.get_by_role('button', name='Save rules').click()
        expect(self.page.get_by_role('complementary')).to_have_count(0)


if __name__ == '__main__':
    unittest.main()
