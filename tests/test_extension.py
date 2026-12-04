"""Run against an unpacked extension and intercepted GitHub pages, never a real account."""
import hashlib
import re
import tempfile
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXTENSION = ROOT / 'extension'
EXT_ID = hashlib.sha256(str(EXTENSION).encode()).hexdigest()[:32].translate(
    str.maketrans('0123456789abcdef', 'abcdefghijklmnop'))
POPUP = f'chrome-extension://{EXT_ID}/popup.html'
RULES = {'defaultAccount': 'home', 'organizations': {'octo-labs': 'work'}}
PULL = 'https://github.com/Octo-Labs/widget/pull/7'
VOLTRON = '/_view_fragments/voltron/pull_requests/show/:user_id/:repository/:id/pull_request_layout(.:format)'

PAGE = '''<!doctype html><title>Page not found · GitHub</title><meta name="user-login" content="personal">
<meta name="route-pattern" content="''' + VOLTRON + '''">
<meta name="fetch-nonce" content="v2:page-nonce"><meta name="release" content="page-release">'''

ACCOUNTS = {'stashedAccounts': [
    {'login': 'work-2', 'name': 'work', 'avatarUrl': '', 'userSessionId': 11},
    {'login': 'WoRK', 'name': 'Person', 'avatarUrl': '', 'userSessionId': 22},
]}
EXPIRED = {'stashedAccounts': [
    {'login': 'work-2', 'name': 'work', 'avatarUrl': '', 'userSessionId': 11},
    {'login': 'work', 'name': 'Person', 'avatarUrl': '', 'userSessionId': None},
]}
NONE = {'stashedAccounts': []}
SIGNED_IN = {'stashedAccounts': [
    {'login': 'WoRK', 'name': 'Person', 'avatarUrl': '', 'userSessionId': None},
    {'login': None, 'name': 'Broken', 'avatarUrl': '', 'userSessionId': 3},
    {'login': 'Home', 'name': 'Home', 'avatarUrl': '', 'userSessionId': 1},
    {'login': 'work-2', 'name': 'work', 'avatarUrl': '', 'userSessionId': 11},
]}
ACCEPTED = {'success': True, 'return_to': None}


def options(page):
    return [re.fullmatch(r'- option "(.*?)"( \[selected\])?', option.aria_snapshot())[1]
            for option in page.get_by_role('option').all()]


def form(request):
    return dict(re.findall(r'name="([^"]+)"\r\n\r\n([^\r]*)', request.post_data))



def highlighted(page):
    return page.evaluate("""() => document.getElementById(
        document.activeElement.getAttribute('aria-activedescendant'))?.textContent ?? null""")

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

    def fixture(self, url=PULL, html=PAGE, accounts=ACCOUNTS, status=200, result=ACCEPTED, live='personal'):
        self.loads, self.switches = [], []
        def page(route):
            self.loads.append(route.request.url)
            route.fulfill(content_type='text/html', body=html)
        def switch(route):
            self.switches.append((route.request.method, form(route.request), route.request.all_headers()))
            route.fulfill(status=status, json=result)
        self.page.route('https://github.com/**', page)
        self.page.route('https://github.com/_side-panels/user.json', lambda route: route.fulfill(json=accounts))
        self.page.route('https://github.com/_global-navigation/payloads.json', lambda route: route.fulfill(
            status=200 if live else 404, json={'user_menu': {'owner': {'login': live}}} if live else {'error': 'Not Found'}))
        self.page.route('https://github.com/switch_account', switch)
        self.browser.add_cookies([{'name': 'user_session', 'value': 'live', 'url': 'https://github.com'}])
        self.page.goto(url)

    def until(self, check, failure):
        for _ in range(60):
            if check():
                return
            self.page.wait_for_timeout(50)
        self.fail(failure)

    def suggestions(self, field):
        field.focus()
        return options(self.popup)

    def test_switches_to_exact_active_session_then_reloads_once(self):
        self.fixture()
        self.until(lambda: self.switches, 'no POST /switch_account')
        self.until(lambda: len(self.loads) == 2, 'no reload after the switch')
        self.page.wait_for_timeout(500)
        self.assertEqual([switch[:2] for switch in self.switches],
                         [('POST', {'user_session_id': '22', 'from': 'nav_panel'})])
        headers = self.switches[0][2]
        self.assertEqual({name: headers[name] for name in ('cookie', 'origin', 'x-fetch-nonce', 'github-verified-fetch')},
                         {'cookie': 'user_session=live', 'origin': 'https://github.com',
                          'x-fetch-nonce': 'v2:page-nonce', 'github-verified-fetch': 'true'})
        self.assertEqual(len(self.loads), 2)

    def test_page_from_before_a_switch_elsewhere_does_not_switch_or_reload(self):
        self.fixture(live='Work')
        self.page.wait_for_timeout(1000)
        self.assertEqual((len(self.switches), len(self.loads)), (0, 1))
        expect(self.page.get_by_text('GitHub already uses @work. Refresh this page')).to_be_visible()

    def test_switches_on_page_account_when_github_hides_live_account(self):
        self.fixture(live=None)
        self.until(lambda: len(self.loads) == 2, 'no reload after the switch')
        self.assertEqual(len(self.switches), 1)

    def test_expired_or_similar_login_offers_sign_in(self):
        self.fixture(accounts=EXPIRED)
        link = self.page.get_by_role('link', name='Sign in as @work')
        expect(link).to_have_attribute('href',
            f'https://github.com/login?add_account=1&login=work&return_to={quote(PULL, safe="")}')
        expect(self.page.get_by_text('Use @work for octo-labs')).to_be_visible()
        self.assertEqual(self.switches, [])
        self.page.get_by_role('button', name='Dismiss suggestion').click()
        expect(self.page.get_by_role('complementary')).to_have_count(0)

    def test_refused_switch_offers_sign_in_without_reload(self):
        self.fixture(status=422, result={'error': 'Unable to switch', 'reason': 'invalid'})
        expect(self.page.get_by_role('link', name='Sign in as @work')).to_be_visible()
        self.assertEqual((len(self.switches), len(self.loads)), (1, 1))

    def test_special_routes_default_and_signed_out(self):
        self.fixture('https://github.com/another', PAGE.replace(VOLTRON, '/:user_id(.:format)'), NONE)
        expect(self.page.get_by_text('Use @home for another')).to_be_visible()
        self.page.evaluate('''() => { history.pushState({}, '', '/settings/profile');
          document.querySelector('[name="route-pattern"]').content = '/settings/profile';
          document.dispatchEvent(new Event('turbo:load')); }''')
        expect(self.page.get_by_text('Use @home for GitHub')).to_be_visible()
        self.page.evaluate('''() => { history.pushState({}, '', '/Octo-Labs/widget/issues/3');
          document.querySelector('[name="user-login"]').content = '';
          document.querySelector('[name="route-pattern"]').content =
            '/_view_fragments/issues/show/:user_id/:repository/:id/issue_layout(.:format)'; }''')
        expect(self.page.get_by_role('complementary')).to_have_count(0)
        self.page.evaluate('document.querySelector(\'[name="user-login"]\').content = "WORK"')
        expect(self.page.get_by_role('complementary')).to_have_count(0)
        self.page.evaluate('document.querySelector(\'[name="user-login"]\').content = "personal"')
        expect(self.page.get_by_text('Use @work for octo-labs')).to_be_visible()

    def test_popup_save_validation_removal_and_live_sync(self):
        self.fixture(accounts=NONE)
        expect(self.page.get_by_text('Use @work for octo-labs')).to_be_visible()
        self.popup.get_by_label('Default account').fill(' Other ')
        self.popup.get_by_role('button', name='Add rule').click()
        self.popup.get_by_label('Owner', exact=True).last.fill('OCTO-LABS')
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

    def test_popup_suggests_signed_in_accounts(self):
        html = PAGE.replace('"personal"', '"home"').replace(VOLTRON, '/:user_id(.:format)')
        self.fixture('https://github.com/another', html, SIGNED_IN)
        self.popup.reload()
        expect(self.popup.get_by_text('Choose one of your signed-in accounts, or type another.')).to_be_visible()
        self.popup.get_by_role('button', name='Add rule').click()
        fields = [self.popup.get_by_label('Default account'), *self.popup.get_by_label('Account', exact=True).all()]
        self.assertEqual([self.suggestions(field) for field in fields], [['home', 'work', 'work-2']] * 3)

    def test_popup_account_menu_filters_and_picks_by_keyboard_and_pointer(self):
        html = PAGE.replace('"personal"', '"home"').replace(VOLTRON, '/:user_id(.:format)')
        self.fixture('https://github.com/another', html, SIGNED_IN)
        self.popup.reload()
        expect(self.popup.get_by_text('Choose one of your signed-in accounts, or type another.')).to_be_visible()
        field = self.popup.get_by_label('Default account')
        field.focus()
        expect(self.popup.get_by_role('option', selected=True)).to_have_accessible_name('home')
        field.fill('WO')
        self.assertEqual(options(self.popup), ['work', 'work-2'])
        field.press('ArrowDown')
        field.press('ArrowDown')
        field.press('Enter')
        expect(field).to_have_value('work-2')
        expect(self.popup.get_by_role('status')).to_have_text('Unsaved changes')
        expect(self.popup.get_by_role('option')).to_have_count(0)
        self.assertEqual(self.popup.evaluate("async () => (await chrome.storage.sync.get('settings')).settings"), RULES)
        field.press('ArrowDown')
        expect(self.popup.get_by_role('option')).to_have_count(3)
        field.press('Escape')
        expect(self.popup.get_by_role('option')).to_have_count(0)
        account = self.popup.get_by_label('Account', exact=True)
        account.focus()
        self.popup.get_by_role('option', name='home', exact=True).click()
        expect(account).to_have_value('home')
        expect(account).to_be_focused()
        expect(self.popup.get_by_role('option')).to_have_count(0)
        account.press('ArrowDown')
        self.popup.get_by_role('option', name='work', exact=True).hover()
        self.assertEqual(highlighted(self.popup), '@work')
        account.press('ArrowDown')
        self.assertEqual(highlighted(self.popup), '@work-2')

    def test_popup_first_run_picks_first_signed_in_account(self):
        html = PAGE.replace('"personal"', '"home"').replace(VOLTRON, '/:user_id(.:format)')
        self.fixture('https://github.com/another', html, SIGNED_IN)
        self.popup.evaluate('chrome.storage.sync.clear()')
        self.popup.reload()
        expect(self.popup.get_by_label('Default account')).to_have_value('home')
        expect(self.popup.get_by_role('status')).to_have_text('Unsaved changes')
        self.assertIsNone(self.popup.evaluate("async () => (await chrome.storage.sync.get('settings')).settings"))
        self.popup.get_by_role('button', name='Save rules').click()
        expect(self.popup.get_by_role('status')).to_have_text('Rules saved')
        self.assertEqual(self.popup.evaluate("async () => (await chrome.storage.sync.get('settings')).settings"),
                         {'defaultAccount': 'home', 'organizations': {}})

    def test_popup_first_run_without_github_tab_shows_examples_as_placeholders(self):
        self.popup.evaluate('chrome.storage.sync.clear()')
        self.popup.reload()
        expect(self.popup.get_by_role('status')).to_have_text('No rules saved yet')
        for label, example in (('Default account', 'octo-personal'), ('Owner', 'octo-labs'), ('Account', 'octo-work')):
            field = self.popup.get_by_label(label, exact=True)
            expect(field).to_have_value('')
            expect(field).to_have_attribute('placeholder', example)
        expect(self.popup.get_by_role('button', name='Save rules')).to_be_disabled()

    def test_popup_without_github_tab_offers_no_suggestions(self):
        self.popup.reload()
        expect(self.popup.get_by_text('Open this on a signed-in GitHub tab to choose from your accounts.')).to_be_visible()
        self.assertEqual(self.suggestions(self.popup.get_by_label('Default account')), [])


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class DemoTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=ROOT))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(channel='chromium')

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.page = self.browser.new_page(viewport={'width': 1280, 'height': 800}, color_scheme='light')
        self.page.goto(f'http://127.0.0.1:{self.server.server_port}/demo/')
        self.popup = self.page.frame_locator('#popup')

    def tearDown(self):
        self.page.close()

    def test_renders_popup_with_mock_accounts_beside_the_panel(self):
        expect(self.popup.get_by_role('status')).to_have_text('Unsaved changes')
        expect(self.popup.get_by_label('Default account')).to_have_value('octo-personal')
        self.popup.get_by_label('Default account').focus()
        self.assertEqual(options(self.popup), ['octo-personal', 'octo-work', 'octo-labs-bot', 'a-very-long-github-username-1234'])
        frame, panel = (self.page.locator(selector).bounding_box() for selector in ('#popup', '#tweaks'))
        self.assertLessEqual(frame['x'] + frame['width'], panel['x'])

    def test_saved_rules_scenario_shows_the_saved_rule(self):
        self.page.get_by_label('Scenario').select_option(label='Rules saved')
        expect(self.popup.get_by_role('status')).to_have_text('Saved in Chrome storage')
        expect(self.popup.get_by_label('Owner', exact=True)).to_have_value('octo-labs')
        expect(self.popup.get_by_label('Account', exact=True)).to_have_value('octo-work')

    def test_tweaks_restyle_the_popup_and_survive_a_scenario_change(self):
        expect(self.popup.get_by_role('status')).to_have_text('Unsaved changes')
        root, field = self.popup.locator('html'), self.popup.get_by_label('Default account')
        self.assertNotEqual(root.evaluate('root => getComputedStyle(root).fontSize'), '18px')
        self.page.get_by_role('slider', name='Text size', exact=True).fill('18')
        expect(self.page.get_by_text('18px', exact=True)).to_be_visible()
        expect(root).to_have_css('font-size', '18px')
        expect(field).to_have_css('font-size', '18px')
        self.page.get_by_label('Background', exact=True).fill('#ff0000')
        expect(self.page.get_by_label('Background hex', exact=True)).to_have_value('#ff0000')
        expect(root).to_have_css('background-color', 'rgb(255, 0, 0)')
        self.page.get_by_label('Scenario').select_option(label='First run, no GitHub tab')
        expect(self.popup.get_by_text('Open this on a signed-in GitHub tab to choose from your accounts.')).to_be_visible()
        expect(root).to_have_css('background-color', 'rgb(255, 0, 0)')
        expect(field).to_have_css('font-size', '18px')
        self.page.get_by_role('button', name='Reset').click()
        expect(root).not_to_have_css('background-color', 'rgb(255, 0, 0)')


if __name__ == '__main__':
    unittest.main()
