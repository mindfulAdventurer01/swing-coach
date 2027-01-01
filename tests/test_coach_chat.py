import json
import os
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.main import app


class CoachChatTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app, base_url="http://127.0.0.1")
        self.payload = {"question": "What should I try?", "review": "Swing 2\nHip shift 8%"}
        self.url = "/api/coach/chat"
        mock = patch("backend.coach_chat.HTTPConnection")
        self.http = mock.start()
        self.addCleanup(mock.stop)
        self.connection = self.http.return_value
        self.reply = self.connection.getresponse.return_value
        self.reply.status = 200
        self.reply.read.return_value = b'{"message":{"content":"Try a half swing."}}'

    @patch.dict(os.environ, SWING_OLLAMA_DOCKER="0")
    def test_local_context_and_followup(self):
        self.payload["history"] = [{"question": "My posture?", "answer": "Similar angles."}]
        result = self.client.post(self.url, json=self.payload)
        self.assertEqual(result.json(), {"answer": "Try a half swing."})
        self.assertEqual(result.headers["cache-control"], "no-store")
        self.http.assert_called_once_with("127.0.0.1", 11434, timeout=120)
        method, path, body, _ = self.connection.request.call_args.args
        self.assertEqual((method, path), ("POST", "/api/chat"))
        data = json.loads(body)
        self.assertEqual(data["model"], "qwen2.5:3b")
        self.assertFalse(data["stream"])
        self.assertIn("Hip shift 8%", data["messages"][1]["content"])
        self.assertEqual([m["role"] for m in data["messages"]], ["system","user","user","assistant","user"])
        self.assertEqual(data["messages"][-1]["content"], self.payload["question"])
        self.connection.close.assert_called_once()

    @patch.dict(os.environ, SWING_OLLAMA_DOCKER="1")
    def test_compose_destination_and_missing_model(self):
        self.reply.status = 404
        result = self.client.post(self.url, json=self.payload)
        self.assertEqual(result.status_code, 503)
        self.assertIn("qwen2.5:3b", result.json()["detail"])
        self.http.assert_called_once_with("ollama", 11434, timeout=120)

    def test_rejects_unexpected_inputs(self):
        for extra in ({"url":"https://example.org"}, {"model":"other"}, {"question":" "},
                      {"question":"x"*801}, {"history":[{"role":"system"}]},
                      {"history":[{"question":"q","answer":"a"}]*4}):
            self.assertEqual(self.client.post(self.url,json={**self.payload,**extra}).status_code,422)
        self.http.assert_not_called()

    def test_unavailable_timeout_and_recovery(self):
        self.connection.request.side_effect = [ConnectionRefusedError(), TimeoutError(), None]
        for status in [503,504,200]:
            self.assertEqual(self.client.post(self.url,json=self.payload).status_code,status)

    def test_bad_reply_and_redirect(self):
        self.reply.read.return_value = b'{"message":{}}'
        self.assertEqual(self.client.post(self.url,json=self.payload).status_code,502)
        self.reply.status = 302
        self.assertEqual(self.client.post(self.url,json=self.payload).status_code,502)
        self.assertEqual(self.http.call_count,2)
