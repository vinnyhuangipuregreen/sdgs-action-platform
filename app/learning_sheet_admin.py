"""Join configured course entries to the read-only worksheet admin service."""
import os
import requests
from fastapi import Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from app.attendance_bridge import ORIGIN as ATTENDANCE_ORIGIN


def upstream(url, token, binary=False):
    try:
        response = requests.get(url, headers={'Authorization': 'Bearer ' + token, 'X-Platform-Embedded': '1'},
                                timeout=(5, 25), allow_redirects=False)
    except requests.RequestException:
        raise HTTPException(503, '學習單管理暫時無法連線，請稍後重試')
    if response.status_code != 200:
        if response.status_code in (401, 403, 404):
            raise HTTPException(response.status_code, {401:'登入已失效，請重新登入',403:'需要管理權限',404:'查無學習單紀錄'}[response.status_code])
        raise HTTPException(503, '學習單資料暫時無法讀取，請稍後重試')
    if binary:
        return Response(response.content, media_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            headers={'Content-Disposition': response.headers.get('Content-Disposition', 'attachment; filename="worksheet.docx"'), 'Cache-Control': 'no-store'})
    try:
        return response.json()
    except ValueError:
        raise HTTPException(503, '學習單服務回傳格式有誤')


def configured_courses(token):
    rows = upstream(ATTENDANCE_ORIGIN + '/api/admin/worksheet-courses', token)
    return [c for c in rows if isinstance(c.get('worksheet_code'), str) and c['worksheet_code'].strip()]


def install_learning_sheet_admin(app, require_admin):
    def token(request):
        return request.headers.get('authorization', '').removeprefix('Bearer ')

    def service(course_id, access):
        course = next((c for c in configured_courses(access) if c['id'] == course_id), None)
        if not course:
            raise HTTPException(404, '此課程未設定學習單代碼')
        # Course values never become arbitrary upstream URLs.
        if course['worksheet_code'] != 'sdgs-worksheet-20261208':
            raise HTTPException(400, '此學習單尚未提供管理介面')
        return os.getenv('WORKSHEET_ORIGIN', 'https://sdgs-worksheet-20261208.vercel.app').rstrip('/')

    @app.get('/api/learning-sheet-admin/courses')
    def courses(request: Request, user=Depends(require_admin)):
        return JSONResponse(configured_courses(token(request)), headers={'Cache-Control':'no-store'})

    @app.get('/api/learning-sheet-admin/courses/{course_id}/responses')
    def responses(course_id: int, request: Request, user=Depends(require_admin)):
        access = token(request)
        return JSONResponse(upstream(service(course_id, access) + '/api/admin/responses', access), headers={'Cache-Control':'no-store'})

    @app.get('/api/learning-sheet-admin/courses/{course_id}/responses/{student_id}')
    def view(course_id: int, student_id: int, request: Request, user=Depends(require_admin)):
        access = token(request)
        return JSONResponse(upstream(service(course_id, access) + f'/api/admin/responses/{student_id}', access), headers={'Cache-Control':'no-store'})

    @app.get('/api/learning-sheet-admin/courses/{course_id}/responses/{student_id}/word')
    def word(course_id: int, student_id: int, request: Request, user=Depends(require_admin)):
        access = token(request)
        return upstream(service(course_id, access) + f'/api/admin/responses/{student_id}/word', access, binary=True)
