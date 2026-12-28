import os
import unittest
from unittest.mock import patch, MagicMock
from io import BytesIO

os.environ.setdefault('FLASK_ENV', 'development')
os.environ.setdefault('SECRET_KEY', 'test-secret-key')

import app as app_module
from app import app, CustomPDF, history_in_memory, users_in_memory


class TranslateTestCase(unittest.TestCase):
    def setUp(self):
        app.config['TESTING'] = True
        app.config['WTF_CSRF_ENABLED'] = False
        self.client = app.test_client()
        history_in_memory.clear()
        users_in_memory.clear()
        app_module._translation_cache.clear()
        app_module._google_cooldown_until = 0.0

    def test_translate_falls_back_to_mymemory_on_429(self):
        mock_google = MagicMock()
        mock_google.translate.side_effect = RuntimeError('You made too many requests to the server')
        with patch.object(app_module, 'GoogleTranslator', return_value=mock_google), \
             patch.object(app_module, '_translate_via_mymemory', return_value=('హలో వరల్డ్', 'en')):
            res = self.client.post('/translate', data={
                'text': 'Hello world',
                'lang_from': 'Auto-Detect',
                'lang_to': 'Telugu',
                'transliterate': 'false',
            })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data['translated_text'], 'హలో వరల్డ్')
        self.assertEqual(data['provider'], 'mymemory')
        self.assertEqual(data['detected_lang'], 'en')

    def test_index_and_health(self):
        res = self.client.get('/')
        self.assertEqual(res.status_code, 200)
        self.assertIn(b'Multilingual Translator', res.data)

        health = self.client.get('/test_backend')
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.data, b'Backend is reachable')

    def test_translate_and_guest_token_tracking(self):
        mock_translator = MagicMock()
        mock_translator.translate.return_value = 'నమస్కారం'
        with patch.object(app_module, 'GoogleTranslator', return_value=mock_translator):
            res = self.client.post('/translate', data={
                'text': 'hello world',
                'lang_from': 'English',
                'lang_to': 'Telugu',
                'transliterate': 'false',
            })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data['translated_text'], 'నమస్కారం')
        self.assertEqual(data['tokens_used'], 2)
        self.assertEqual(data['tokens_remaining'], 48)

    def test_translate_invalid_language_returns_400(self):
        res = self.client.post('/translate', data={
            'text': 'hello',
            'lang_from': 'Klingon',
            'lang_to': 'English',
            'transliterate': 'false',
        })
        self.assertEqual(res.status_code, 400)

    def test_transliterate_indic_to_roman_and_roman_to_indic(self):
        res_roman = self.client.post('/transliterate', data={
            'text': 'नमस्ते',
            'lang_to': 'English',
        })
        self.assertEqual(res_roman.status_code, 200)
        self.assertIn('transliterated_text', res_roman.get_json())

        res_indic = self.client.post('/transliterate', data={
            'text': 'namaste',
            'lang_to': 'Hindi',
        })
        self.assertEqual(res_indic.status_code, 200)
        self.assertTrue(len(res_indic.get_json()['transliterated_text']) > 0)

    def test_transliterate_translate_uses_iso_code(self):
        captured = {}

        def fake_translator(source, target):
            captured['source'] = source
            captured['target'] = target
            m = MagicMock()
            m.translate.return_value = 'Hello'
            return m

        with patch.object(app_module, 'GoogleTranslator', side_effect=fake_translator):
            res = self.client.post('/translate', data={
                'text': 'నమస్కారం',
                'lang_from': 'Auto-Detect',
                'lang_to': 'English',
                'transliterate': 'true',
            })
        self.assertEqual(res.status_code, 200)
        self.assertEqual(captured['source'], 'te')
        self.assertEqual(captured['target'], 'en')

    def test_transliterate_auto_detect_to_indic_returns_pronunciation(self):
        captured = {}

        def fake_translator(source, target):
            captured['source'] = source
            captured['target'] = target
            m = MagicMock()
            m.translate.return_value = 'హలో వరల్డ్'
            return m

        with patch.object(app_module, 'GoogleTranslator', side_effect=fake_translator):
            res = self.client.post('/translate', data={
                'text': 'Hello world',
                'lang_from': 'Auto-Detect',
                'lang_to': 'Telugu',
                'transliterate': 'true',
            })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(captured['source'], 'auto')
        self.assertEqual(captured['target'], 'te')
        self.assertEqual(data['translated_text'], 'హలో వరల్డ్')
        self.assertEqual(data['output_transliteration'], 'halo varalḍ')

    def test_history_pagination(self):
        res = self.client.get('/history?page=0')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIsInstance(data, dict)
        self.assertIn('entries', data)
        self.assertEqual(data['page'], 1)
        self.assertIsInstance(data['entries'], list)

    def test_register_login_logout_validation(self):
        res_short = self.client.post('/register', data={'username': 'ab', 'password': '123'})
        self.assertEqual(res_short.status_code, 200)
        self.assertEqual(len(users_in_memory), 0)

        res_reg = self.client.post('/register', data={
            'username': 'testuser',
            'password': 'strongpassword',
        }, follow_redirects=False)
        self.assertEqual(res_reg.status_code, 302)

        status = self.client.get('/token_status').get_json()
        self.assertTrue(status['is_registered'])
        self.assertEqual(status['tokens_limit'], 500)

        self.client.get('/logout')
        status_after = self.client.get('/token_status').get_json()
        self.assertFalse(status_after['is_registered'])
        self.assertEqual(status_after['tokens_limit'], 50)

    def test_registered_user_keeps_500_tokens_and_profile_works(self):
        res_reg = self.client.post('/register', data={
            'full_name': 'Abhi Reddy',
            'username': 'abhi_test',
            'password': 'strongpassword',
        }, follow_redirects=False)
        self.assertEqual(res_reg.status_code, 302)

        # Simulate Vercel serverless cold-start (in-memory store wiped on another Lambda)
        users_in_memory.clear()

        status = self.client.get('/token_status').get_json()
        self.assertTrue(status['is_registered'])
        self.assertEqual(status['tokens_limit'], 500)
        self.assertEqual(status['tokens_remaining'], 500)
        self.assertEqual(status['display_name'], 'Abhi Reddy')

        prof = self.client.get('/profile')
        self.assertEqual(prof.status_code, 200)
        self.assertIn(b'Abhi Reddy', prof.data)
        self.assertIn(b'500 tokens/day', prof.data)

        upd = self.client.post('/profile', data={'full_name': 'Abhilash Jukanti'}, follow_redirects=True)
        self.assertEqual(upd.status_code, 200)
        self.assertIn(b'Abhilash Jukanti', upd.data)

    def test_speak_language_resolution(self):
        def fake_gtts(text, lang, slow=False):
            m = MagicMock()
            m.write_to_fp.side_effect = lambda fp: fp.write(b'ID3fake')
            return m

        with patch.object(app_module, 'gTTS', side_effect=fake_gtts):
            res = self.client.post('/speak', data={
                'text': '你好',
                'lang_to': 'Chinese (simplified)',
            })
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.mimetype, 'audio/mpeg')

        res_bad = self.client.post('/speak', data={
            'text': 'hello',
            'lang_to': 'Xhosa',
        })
        self.assertEqual(res_bad.status_code, 400)

    def test_import_extension_validation(self):
        res = self.client.post('/import_pdf', data={
            'file': (BytesIO(b'not a pdf'), 'notes.txt'),
        }, content_type='multipart/form-data')
        self.assertEqual(res.status_code, 400)

        res_txt = self.client.post('/import_txt', data={
            'file': (BytesIO(b'hello world'), 'notes.txt'),
        }, content_type='multipart/form-data')
        self.assertEqual(res_txt.status_code, 200)
        self.assertEqual(res_txt.get_json()['content'], 'hello world')

    def test_chinese_font_file_exists_and_pdf_loads(self):
        pdf = CustomPDF()
        pdf.setup_fonts(app.root_path)
        self.assertTrue(pdf.font_cache.get('NotoChinese', False))
        self.assertTrue(pdf.font_cache.get('NotoTelugu', False))

    def test_download_translated_pdf_validation(self):
        res = self.client.post('/download_translated_pdf', data={
            'text': '',
            'translated_text': '',
        })
        self.assertEqual(res.status_code, 400)

    def test_translate_multi_compare_three_languages(self):
        def fake_fallback(text, src, tgt):
            mapping = {'te': 'నమస్కారం', 'hi': 'नमस्ते', 'es': 'Hola'}
            return mapping.get(tgt, text), 'mymemory', 'en'

        with patch.object(app_module, 'translate_with_fallback', side_effect=fake_fallback):
            res = self.client.post('/translate_multi', data={
                'text': 'Hello',
                'lang_from': 'Auto-Detect',
                'targets': 'Telugu,Hindi,Spanish',
            })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(len(data['results']), 3)
        self.assertEqual(data['results'][0]['translated_text'], 'నమస్కారం')
        self.assertEqual(data['results'][0]['pronunciation'], 'namaskāraṃ')
        self.assertEqual(data['results'][2]['translated_text'], 'Hola')
        self.assertEqual(data['tokens_remaining'], 47)

    def test_verify_translation_returns_confidence_score(self):
        with patch.object(app_module, 'translate_with_fallback', return_value=('Good morning', 'mymemory', None)):
            res = self.client.post('/verify_translation', data={
                'source_text': 'Good morning',
                'translated_text': 'శుభోదయం',
                'source_lang': 'English',
                'target_lang': 'Telugu',
            })
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data['confidence'], 100)
        self.assertEqual(data['back_translated'], 'Good morning')


if __name__ == '__main__':
    unittest.main()
