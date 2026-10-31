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
p.add_argument('--app-title', default='Inkscape')
p.add_argument('--expected-pid', type=int, default=0, help='Allow a verified application startup dialog without a title')
p.add_argument('--owner', type=int, default=0, help='Spine main window for owned native dialogs')
p.add_argument('--out', required=True)
p.add_argument('action', choices=['snap', 'click', 'shiftclick', 'doubleclick', 'rightclick', 'drag', 'key', 'type', 'maximize', 'wheel', 'english', 'path', 'edit', 'batch'])
p.add_argument('values', nargs='*')
a = p.parse_args()
h = a.window or u.GetForegroundWindow()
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
owned_dialog = a.owner and a.app_title in owner_title.value and owner_pid.value == process_id.value
verified_pid = a.expected_pid and process_id.value == a.expected_pid
if a.app_title not in title.value and not owned_dialog and not verified_pid:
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

def chord(*codes):
    for code in codes:
        vk(code)
        time.sleep(.025)
    for code in reversed(codes):
        vk(code, True)

def tap(x, y, twice=False):
    point(x, y)
    for _ in range(2 if twice else 1):
        u.mouse_event(2, 0, 0, 0, 0)
        time.sleep(.04)
        u.mouse_event(4, 0, 0, 0, 0)
        time.sleep(.06)

def type_text(value):
    raw = value.encode('utf-16-le')
    for i in range(0, len(raw), 2):
        code = int.from_bytes(raw[i:i+2], 'little')
        pair = (INPUT*2)(INPUT(type=1, ki=KEYBDINPUT(0, code, 4, 0, 0)), INPUT(type=1, ki=KEYBDINPUT(0, code, 6, 0, 0)))
        if u.SendInput(2, pair, c.sizeof(INPUT)) != 2:
            raise SystemExit('Text input failed')
        time.sleep(.005)

def edit_field(x, y, value):
    tap(x, y, True)
    chord(17,65)
    type_text(value)
    chord(13)
    time.sleep(.1)

def draw_path(nodes, offset=(0,0)):
    for node in nodes:
        x, y = node[0]+offset[0], node[1]+offset[1]
        point(x, y)
        u.mouse_event(2, 0, 0, 0, 0)
        try:
            if len(node)==4:
                for step in range(1,13):
                    point(x+(node[2]-node[0])*step/12, y+(node[3]-node[1])*step/12)
                    time.sleep(.009)
            time.sleep(.025)
        finally:
            u.mouse_event(4, 0, 0, 0, 0)
        time.sleep(.065)
    tap(nodes[0][0]+offset[0],nodes[0][1]+offset[1])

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
    named = {'CTRL':17, 'SHIFT':16, 'ALT':18, 'ENTER':13, 'ESC':27, 'TAB':9, 'SPACE':32, 'DELETE':46, 'BACKSPACE':8, 'HOME':36, 'END':35, 'LEFT':37, 'UP':38, 'RIGHT':39, 'DOWN':40, 'F1':112, 'F2':113, 'F3':114, 'F4':115, 'F5':116, 'F6':117, 'F7':118, 'F8':119}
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
elif a.action in ('type', 'edit'):
    if a.action == 'edit':
        point(*a.values[:2])
        for _ in range(2):
            u.mouse_event(2, 0, 0, 0, 0)
            time.sleep(.05)
            u.mouse_event(4, 0, 0, 0, 0)
            time.sleep(.07)
        vk(17)
        vk(65)
        vk(65, True)
        vk(17, True)
        time.sleep(.1)
    raw = a.values[2 if a.action == 'edit' else 0].encode('utf-16-le')
    for i in range(0, len(raw), 2):
        code = int.from_bytes(raw[i:i+2], 'little')
        down = INPUT(type=1, ki=KEYBDINPUT(0, code, 4, 0, 0))
        up = INPUT(type=1, ki=KEYBDINPUT(0, code, 6, 0, 0))
        pair = (INPUT*2)(down, up)
        if u.SendInput(2, pair, c.sizeof(INPUT)) != 2:
            raise SystemExit('Text input failed')
        time.sleep(.01)
    if a.action == 'edit':
        vk(13)
        vk(13, True)
elif a.action == 'maximize':
    u.ShowWindow(h, 3)
elif a.action == 'wheel':
    point(*a.values[:2])
    u.mouse_event(0x0800, 0, 0, int(a.values[2])*120, 0)
elif a.action == 'english':
    u.LoadKeyboardLayoutW.restype = c.c_void_p
    layout = u.LoadKeyboardLayoutW('00000409', 0)
    u.PostMessageW(h, 0x0050, 0, layout)
elif a.action == 'path':
    nodes = [list(map(int, value.split(','))) for value in a.values]
    for node in nodes:
        point(*node[:2])
        u.mouse_event(2, 0, 0, 0, 0)
        try:
            if len(node) == 4:
                for step in range(1, 13):
                    point(node[0]+(node[2]-node[0])*step/12, node[1]+(node[3]-node[1])*step/12)
                    time.sleep(.009)
            time.sleep(.025)
        finally:
            u.mouse_event(4, 0, 0, 0, 0)
        time.sleep(.055)
    point(*nodes[0][:2])
    u.mouse_event(2, 0, 0, 0, 0)
    u.mouse_event(4, 0, 0, 0, 0)
elif a.action == 'batch':
    actions = json.loads(Path(a.values[0]).read_text(encoding='utf-8'))
    for item in actions:
        fg = u.GetForegroundWindow()
        fg_pid = w.DWORD()
        u.GetWindowThreadProcessId(fg,c.byref(fg_pid))
        if fg_pid.value != process_id.value:
            raise SystemExit('Focus left target application; stopped batch')
        kind = item['type']
        if kind == 'click': tap(*item['at'])
        elif kind == 'key': chord(*item['codes'])
        elif kind == 'text': type_text(item['text'])
        elif kind == 'edit': edit_field(*item['at'],item['text'])
        elif kind == 'pause': time.sleep(min(item['seconds'],3))
        elif kind == 'path': draw_path(item['nodes'],item.get('offset',[0,0]))
        elif kind == 'shape':
            tap(21,385)
            chord(27)
            draw_path(item['nodes'],item.get('offset',[358,179]))
            time.sleep(.12)
            if 'stroke' in item:
                vk(16)
                try: tap(60 if item['stroke'] else 25,1022)
                finally: vk(16,True)
            if 'fill_at' in item: edit_field(*item['fill_at'],item['fill'])
        elif kind == 'layer':
            tap(21,385)
            chord(27)
            chord(17,16,78)
            time.sleep(.4)
            current_title = c.create_unicode_buffer(512)
            u.GetWindowTextW(u.GetForegroundWindow(),current_title,512)
            if current_title.value != 'Add Layer':
                raise SystemExit('Layer dialog not found')
            chord(17,65)
            type_text(item['name'])
            chord(13)
            time.sleep(.4)
        else: raise SystemExit('Unknown batch action '+kind)
        time.sleep(.12)
time.sleep(.45)
u.GetWindowRect(h, c.byref(r))
out = Path(a.out)
out.parent.mkdir(parents=True, exist_ok=True)
ImageGrab.grab(bbox=(r.left,r.top,r.right,r.bottom), all_screens=True).save(out)
print(json.dumps({'window':h, 'title':title.value, 'rect':[r.left,r.top,r.right,r.bottom], 'action':a.action, 'screenshot':str(out)}))
