import argparse
import ctypes as c
import json
import time
from ctypes import wintypes as w
from pathlib import Path
from PIL import ImageGrab

u = c.windll.user32
u.SetProcessDPIAware()
u.GetForegroundWindow.restype = w.HWND
u.IsWindow.argtypes = [w.HWND]
u.GetWindowRect.argtypes = [w.HWND, c.POINTER(w.RECT)]
u.SetForegroundWindow.argtypes = [w.HWND]

class MOUSEINPUT(c.Structure):
    _fields_ = [('dx', w.LONG), ('dy', w.LONG), ('mouseData', w.DWORD), ('dwFlags', w.DWORD), ('time', w.DWORD), ('dwExtraInfo', c.c_size_t)]

class KEYBDINPUT(c.Structure):
    _fields_ = [('wVk', w.WORD), ('wScan', w.WORD), ('dwFlags', w.DWORD), ('time', w.DWORD), ('dwExtraInfo', c.c_size_t)]

class HARDWAREINPUT(c.Structure):
    _fields_ = [('uMsg', w.DWORD), ('wParamL', w.WORD), ('wParamH', w.WORD)]

class UNION(c.Union):
    _fields_ = [('mi', MOUSEINPUT), ('ki', KEYBDINPUT), ('hi', HARDWAREINPUT)]

class INPUT(c.Structure):
    _anonymous_ = ('data',)
    _fields_ = [('type', w.DWORD), ('data', UNION)]

p = argparse.ArgumentParser()
p.add_argument('--window', type=int, required=True)
p.add_argument('--owner', type=int, default=0, help='Spine main window for owned native dialogs')
p.add_argument('--out', required=True)
p.add_argument('action', choices=['snap', 'click', 'shiftclick', 'doubleclick', 'rightclick', 'drag', 'key', 'type', 'maximize', 'wheel'])
p.add_argument('values', nargs='*')
a = p.parse_args()
h = a.window
if not u.IsWindow(h):
    raise SystemExit('Target window is gone')
title = c.create_unicode_buffer(512)
u.GetWindowTextW(h, title, 512)
process_id = w.DWORD()
u.GetWindowThreadProcessId(h, c.byref(process_id))
owner_pid = w.DWORD()
owner_title = c.create_unicode_buffer(512)
if a.owner:
    u.GetWindowThreadProcessId(a.owner, c.byref(owner_pid))
    u.GetWindowTextW(a.owner, owner_title, 512)
owned_dialog = a.owner and 'Spine' in owner_title.value and owner_pid.value == process_id.value
if 'Spine' not in title.value and not owned_dialog:
    raise SystemExit('Unexpected target title: ' + title.value)
if u.IsIconic(h):
    u.ShowWindow(h, 9)
u.SetForegroundWindow(h)
time.sleep(.3)
if u.GetForegroundWindow() != h:
    raise SystemExit('Target is not foreground; refusing input')
r = w.RECT()
u.GetWindowRect(h, c.byref(r))

def point(x, y):
    x, y = int(x), int(y)
    if not (0 <= x < r.right-r.left and 0 <= y < r.bottom-r.top):
        raise SystemExit('Point outside target')
    u.SetCursorPos(r.left+x, r.top+y)

def vk(code, up=False):
    u.keybd_event(code, 0, 2 if up else 0, 0)

if a.action in ('click', 'shiftclick', 'doubleclick', 'rightclick'):
    point(*a.values)
    if a.action == 'shiftclick':
        vk(16)
    try:
        for repeat in range(2 if a.action == 'doubleclick' else 1):
            u.mouse_event(8 if a.action == 'rightclick' else 2, 0, 0, 0, 0)
            time.sleep(.06)
            u.mouse_event(16 if a.action == 'rightclick' else 4, 0, 0, 0, 0)
            time.sleep(.07)
    finally:
        if a.action == 'shiftclick':
            vk(16, True)
elif a.action == 'drag':
    x1, y1, x2, y2 = map(int, a.values)
    point(x1, y1)
    u.mouse_event(2, 0, 0, 0, 0)
    try:
        for step in range(1, 21):
            point(x1+(x2-x1)*step/20, y1+(y2-y1)*step/20)
            time.sleep(.02)
    finally:
        u.mouse_event(4, 0, 0, 0, 0)
elif a.action == 'key':
    named = {'CTRL':17, 'SHIFT':16, 'ALT':18, 'ENTER':13, 'ESC':27, 'TAB':9, 'SPACE':32, 'DELETE':46, 'BACKSPACE':8, 'HOME':36, 'END':35, 'LEFT':37, 'UP':38, 'RIGHT':39, 'DOWN':40, 'F2':113}
    names = a.values[0].upper().split('+')
    keys = [named.get(k, ord(k) if len(k)==1 else 0) for k in names]
    if 0 in keys:
        raise SystemExit('Unknown key')
    try:
        for k in keys:
            vk(k)
            time.sleep(.04)
    finally:
        for k in reversed(keys):
            vk(k, True)
elif a.action == 'type':
    raw = a.values[0].encode('utf-16-le')
    for i in range(0, len(raw), 2):
        code = int.from_bytes(raw[i:i+2], 'little')
        down = INPUT(type=1, ki=KEYBDINPUT(0, code, 4, 0, 0))
        up = INPUT(type=1, ki=KEYBDINPUT(0, code, 6, 0, 0))
        pair = (INPUT*2)(down, up)
        if u.SendInput(2, pair, c.sizeof(INPUT)) != 2:
            raise SystemExit('Text input failed')
        time.sleep(.01)
elif a.action == 'maximize':
    u.ShowWindow(h, 3)
elif a.action == 'wheel':
    point(*a.values[:2])
    u.mouse_event(0x0800, 0, 0, int(a.values[2])*120, 0)
time.sleep(.45)
u.GetWindowRect(h, c.byref(r))
out = Path(a.out)
out.parent.mkdir(parents=True, exist_ok=True)
ImageGrab.grab(bbox=(r.left,r.top,r.right,r.bottom), all_screens=True).save(out)
print(json.dumps({'window':h, 'title':title.value, 'rect':[r.left,r.top,r.right,r.bottom], 'action':a.action, 'screenshot':str(out)}))
