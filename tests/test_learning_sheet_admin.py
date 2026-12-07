import unittest
from types import SimpleNamespace
from unittest.mock import patch
from app.auth import create_access_token
from tests import test_attendance_bridge


class SheetAdminTests(unittest.TestCase):
    setUp = test_attendance_bridge.AttendanceBridgeTests.setUp
    tearDown = test_attendance_bridge.AttendanceBridgeTests.tearDown

    def reply(self, data=None, status=200, content=b'PKdocx'):
        return SimpleNamespace(status_code=status, content=content, headers={'Content-Disposition':'attachment; filename="worksheet.docx"'}, json=lambda:data)

    def test_guests_and_students_are_rejected_without_upstream_requests(self):
        with patch('app.learning_sheet_admin.requests.get') as remote:
            self.assertEqual(self.client.get('/api/learning-sheet-admin/courses').status_code,401)
            token=create_access_token({'id':1,'email':'student','name':'Student','role':'student'})
            self.assertEqual(self.client.get('/api/learning-sheet-admin/courses',headers={'Authorization':'Bearer '+token}).status_code,403)
            remote.assert_not_called()

    def test_only_configured_courses_are_visible_and_unknown_codes_never_become_urls(self):
        rows=[{'id':13,'worksheet_code':'sdgs-worksheet-20261208'}, {'id':12,'worksheet_code':''}, {'id':14,'worksheet_code':'https://evil.invalid'}]
        with patch('app.learning_sheet_admin.requests.get',return_value=self.reply(rows)) as remote:
            response=self.client.get('/api/learning-sheet-admin/courses',headers=self.headers)
            self.assertEqual([r['id'] for r in response.json()],[13,14])
            self.assertEqual(response.headers['cache-control'],'no-store')
            self.assertEqual(self.client.get('/api/learning-sheet-admin/courses/12/responses',headers=self.headers).status_code,404)
            self.assertEqual(self.client.get('/api/learning-sheet-admin/courses/14/responses',headers=self.headers).status_code,400)
            self.assertTrue(all('/api/admin/worksheet-courses' in c.args[0] for c in remote.call_args_list))

    def test_list_detail_and_binary_download_forward_verified_staff_token(self):
        course=self.reply([{'id':13,'worksheet_code':'sdgs-worksheet-20261208'}])
        for suffix,payload in [('',[{'student_id':7,'name':'Learner'}]),('/7',{'name':'Learner'}),('/7/word',None)]:
            with patch('app.learning_sheet_admin.requests.get',side_effect=[course,self.reply(payload)]) as remote:
                response=self.client.get('/api/learning-sheet-admin/courses/13/responses'+suffix,headers=self.headers)
                self.assertEqual(response.status_code,200,response.text)
                self.assertEqual(remote.call_args.kwargs['headers']['Authorization'],'Bearer '+self.token)
                self.assertEqual(response.headers['cache-control'],'no-store')
                if suffix.endswith('word'):self.assertEqual(response.content,b'PKdocx')
                else:self.assertEqual(response.json(),payload)
