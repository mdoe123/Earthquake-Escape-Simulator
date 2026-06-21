"""
地震逃生模拟器 - 事件编辑器
思维导图式事件管理工具，支持增删改查事件链
启动: python editor.py
访问: http://localhost:5000
"""

import json
import os
import sys
from flask import Flask, render_template, request, jsonify
from ai_agent import generate_event, load_cache, save_cache

app = Flask(__name__)

EVENT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'event', 'event.json')
LAYOUT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'layout.json')


def load_events():
    with open(EVENT_FILE, 'r', encoding='utf-8') as f:
        return json.load(f)


def save_events(events):
    with open(EVENT_FILE, 'w', encoding='utf-8') as f:
        json.dump(events, f, ensure_ascii=False, indent=2)


def load_layout():
    if not os.path.exists(LAYOUT_FILE):
        return {}
    try:
        with open(LAYOUT_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return {}


def save_layout(layout):
    with open(LAYOUT_FILE, 'w', encoding='utf-8') as f:
        json.dump(layout, f, ensure_ascii=False, indent=2)


def auto_layout(events):
    """自动布局：按 required_events 层级排列，层间预留多行空间避免重叠"""
    layout = {}
    event_map = {e['id']: e for e in events}

    # 构建父子关系（基于 required_events）
    children_map = {}
    for ev in events:
        for req_id in ev.get('required_events', []):
            children_map.setdefault(req_id, []).append(ev['id'])

    roots = [e for e in events if not e.get('required_events')]

    # BFS 分层
    levels = {}  # id -> level
    queue = [(r['id'], 0) for r in roots]
    visited = set()
    while queue:
        eid, lv = queue.pop(0)
        if eid in visited:
            levels[eid] = max(levels.get(eid, 0), lv)
            continue
        visited.add(eid)
        levels[eid] = lv
        for cid in children_map.get(eid, []):
            queue.append((cid, lv + 1))

    # 未访问到的孤立节点放到最后一层
    max_lv = max(levels.values()) if levels else 0
    for ev in events:
        if ev['id'] not in levels:
            max_lv += 1
            levels[ev['id']] = max_lv

    # 按层组织
    by_level = {}
    for eid, lv in levels.items():
        by_level.setdefault(lv, []).append(eid)

    # 排列坐标 - 逐层累加 y，确保层间不重叠
    NODE_W, NODE_H = 200, 80
    GAP_X, GAP_Y = 60, 50
    MAX_PER_ROW = 6
    current_y = 0
    for lv in sorted(by_level.keys()):
        ids = sorted(by_level[lv])
        rows = [ids[i:i + MAX_PER_ROW] for i in range(0, len(ids), MAX_PER_ROW)]
        for rowIdx, row in enumerate(rows):
            total_w = len(row) * NODE_W + max(0, len(row) - 1) * GAP_X
            start_x = -total_w / 2
            for i, eid in enumerate(row):
                layout[str(eid)] = {
                    'x': start_x + i * (NODE_W + GAP_X),
                    'y': current_y + rowIdx * (NODE_H + GAP_Y)
                }
        # 下一层 y 起点 = 当前层所有行总高度 + 层间距
        rows_count = len(rows)
        current_y += rows_count * (NODE_H + GAP_Y) + GAP_Y
    return layout


def build_tree(events):
    """构建事件树：按 required_events 关系建立父子结构"""
    event_map = {e['id']: e for e in events}
    children_map = {}

    for ev in events:
        for req_id in ev.get('required_events', []):
            children_map.setdefault(req_id, []).append(ev['id'])

    roots = [e for e in events if not e.get('required_events')]

    def build_node(ev):
        node = {
            'id': ev['id'],
            'title': ev['title'],
            'event': ev.get('event', 'permanent'),
            'time': ev.get('time', 0),
            'text': ev.get('text', ''),
            'choices': ev.get('choices', []),
            'required_events': ev.get('required_events', []),
            'illegal_preceding_id': ev.get('illegal_preceding_id', []),
            'achievement': ev.get('achievement'),
            'restricted_terrain': ev.get('restricted_terrain', []),
            'restricted_location': ev.get('restricted_location', []),
            'call_function': ev.get('call_function', ''),
            'startup': ev.get('startup', False),
            'eew_received': ev.get('eew_received'),
            'required_career': ev.get('required_career', []),
            'required_hobby': ev.get('required_hobby', []),
            'required_weather': ev.get('required_weather', []),
            'required_landform': ev.get('required_landform', []),
            'required_building': ev.get('required_building', []),
            'required_vars': ev.get('required_vars', []),
            'completion_time': ev.get('completion_time', 30),
            'trigger_time_min': ev.get('trigger_time_min', 0),
            'trigger_time_max': ev.get('trigger_time_max', 0),
            'children': []
        }
        for child_id in children_map.get(ev['id'], []):
            child_ev = event_map.get(child_id)
            if child_ev:
                node['children'].append(build_node(child_ev))
        return node

    return [build_node(r) for r in roots]


# ==================== 校验 ====================

def validate_event(ev, events):
    """保存前校验事件，返回 (ok, error_message)"""
    # 标题校验
    title = (ev.get('title') or '').strip()
    if not title:
        return False, '标题不能为空'
    # 描述校验
    text = (ev.get('text') or '').strip()
    if not text:
        return False, '描述不能为空'
    # 循环依赖校验（required_events 不能形成环）
    req = ev.get('required_events', [])
    if req:
        event_map = {e['id']: e for e in events}
        visited = set()
        def has_cycle(eid):
            if eid == ev['id']:
                return True
            if eid in visited:
                return False
            visited.add(eid)
            other = event_map.get(eid)
            if not other:
                return False
            for r in other.get('required_events', []):
                if has_cycle(r):
                    return True
            return False
        for r in req:
            if r == ev['id']:
                return False, '不能将自己设为前置事件'
            if has_cycle(r):
                return False, f'检测到循环依赖：{ev["id"]} → {r}'
    return True, ''


# ==================== 软删除 ====================

TRASH_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'trash.json')


def load_trash():
    if not os.path.exists(TRASH_FILE):
        return []
    try:
        with open(TRASH_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return []


def save_trash(trash):
    with open(TRASH_FILE, 'w', encoding='utf-8') as f:
        json.dump(trash, f, ensure_ascii=False, indent=2)


@app.route('/')
def index():
    return render_template('editor.html')


@app.route('/api/achievements')
def api_achievements():
    ach_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'achievement', 'achievement.json')
    try:
        with open(ach_file, 'r', encoding='utf-8') as f:
            return jsonify({'achievements': json.load(f)})
    except Exception as e:
        return jsonify({'achievements': [], 'error': str(e)})


@app.route('/api/events')
def api_events():
    events = load_events()
    tree = build_tree(events)
    layout = load_layout()
    # 补全缺失的节点位置
    changed = False
    for ev in events:
        key = str(ev['id'])
        if key not in layout:
            changed = True
    if changed or not layout:
        layout = auto_layout(events)
        save_layout(layout)
    return jsonify({'events': events, 'tree': tree, 'layout': layout, 'next_id': max(e['id'] for e in events) + 1 if events else 1001})


@app.route('/api/layout/save', methods=['POST'])
def api_layout_save():
    data = request.json
    save_layout(data.get('layout', {}))
    return jsonify({'success': True})


@app.route('/api/layout/auto', methods=['POST'])
def api_layout_auto():
    events = load_events()
    layout = auto_layout(events)
    save_layout(layout)
    return jsonify({'success': True, 'layout': layout})


@app.route('/api/event/<int:event_id>')
def api_event(event_id):
    events = load_events()
    for ev in events:
        if ev['id'] == event_id:
            return jsonify(ev)
    return jsonify({'error': 'not found'}), 404


@app.route('/api/event/save', methods=['POST'])
def api_save():
    data = request.json
    events = load_events()

    # 校验
    ok, err = validate_event(data, events)
    if not ok:
        return jsonify({'success': False, 'error': err}), 400

    for i, ev in enumerate(events):
        if ev['id'] == data['id']:
            data.pop('_show_children', None)
            events[i] = data
            save_events(events)
            return jsonify({'success': True})

    return jsonify({'error': 'not found'}), 404


@app.route('/api/event/add', methods=['POST'])
def api_add():
    data = request.json
    events = load_events()

    # 校验
    ok, err = validate_event(data, events)
    if not ok:
        return jsonify({'success': False, 'error': err}), 400

    new_id = max(e['id'] for e in events) + 1 if events else 1001

    new_event = {
        'id': new_id,
        'event': data.get('event', 'permanent'),
        'time': data.get('time', 1),
        'title': data.get('title', '新事件'),
        'text': data.get('text', ''),
        'startup': data.get('startup', False),
        'eew_received': data.get('eew_received'),
        'required_events': data.get('required_events', []),
        'required_career': data.get('required_career', []),
        'required_hobby': data.get('required_hobby', []),
        'required_weather': data.get('required_weather', []),
        'required_landform': data.get('required_landform', []),
        'required_building': data.get('required_building', []),
        'required_vars': data.get('required_vars', []),
        'completion_time': data.get('completion_time', 30),
        'trigger_time_min': data.get('trigger_time_min', 0),
        'trigger_time_max': data.get('trigger_time_max', 0),
        'illegal_preceding_id': data.get('illegal_preceding_id', []),
        'achievement': data.get('achievement'),
        'restricted_terrain': data.get('restricted_terrain', []),
        'restricted_location': data.get('restricted_location', []),
        'call_function': data.get('call_function', ''),
        'choices': data.get('choices', [])
    }
    events.append(new_event)
    save_events(events)
    return jsonify({'success': True, 'id': new_id})


@app.route('/api/event/delete/<int:event_id>', methods=['POST'])
def api_delete(event_id):
    """软删除：将事件移入 trash.json，并清理其他事件对它的引用"""
    events = load_events()

    target = None
    for ev in events:
        if ev['id'] == event_id:
            target = ev
            break
    if not target:
        return jsonify({'error': 'not found'}), 404

    # 记录被清理的引用，便于恢复
    removed_refs = []
    for ev in events:
        if ev['id'] == event_id:
            continue
        # required_events
        before = list(ev.get('required_events', []))
        after = [r for r in before if r != event_id]
        if before != after:
            removed_refs.append({'from': ev['id'], 'field': 'required_events', 'values': [r for r in before if r == event_id]})
            ev['required_events'] = after
        # illegal_preceding_id
        before = list(ev.get('illegal_preceding_id', []))
        after = [r for r in before if r != event_id]
        if before != after:
            removed_refs.append({'from': ev['id'], 'field': 'illegal_preceding_id', 'values': [r for r in before if r == event_id]})
            ev['illegal_preceding_id'] = after
        # choices.next_event
        for ch in ev.get('choices', []):
            if ch.get('next_event') == event_id:
                removed_refs.append({'from': ev['id'], 'field': 'choices.next_event', 'choice_text': ch.get('text', '')})
                ch['next_event'] = None

    # 移入回收站
    trash = load_trash()
    trash_entry = {
        'event': target,
        'removed_refs': removed_refs,
        'deleted_at': __import__('datetime').datetime.now().isoformat()
    }
    trash.append(trash_entry)

    events = [e for e in events if e['id'] != event_id]
    save_events(events)
    save_trash(trash)
    return jsonify({'success': True, 'trash_count': len(trash)})


@app.route('/api/event/trash')
def api_trash_list():
    """列出回收站事件"""
    trash = load_trash()
    # 返回简要信息
    items = [{
        'id': t['event']['id'],
        'title': t['event'].get('title', ''),
        'deleted_at': t.get('deleted_at', ''),
        'removed_refs_count': len(t.get('removed_refs', []))
    } for t in trash]
    return jsonify({'trash': items, 'count': len(items)})


@app.route('/api/event/trash/<int:event_id>', methods=['GET'])
def api_trash_detail(event_id):
    """查看回收站事件详情"""
    trash = load_trash()
    for t in trash:
        if t['event']['id'] == event_id:
            return jsonify(t)
    return jsonify({'error': 'not found'}), 404


@app.route('/api/event/restore/<int:event_id>', methods=['POST'])
def api_restore(event_id):
    """从回收站恢复事件，并尝试还原被清理的引用"""
    trash = load_trash()
    target_entry = None
    for t in trash:
        if t['event']['id'] == event_id:
            target_entry = t
            break
    if not target_entry:
        return jsonify({'error': '回收站中未找到该事件'}), 404

    events = load_events()
    # 检查 ID 冲突
    existing_ids = {e['id'] for e in events}
    if event_id in existing_ids:
        return jsonify({'error': f'ID {event_id} 已存在于事件列表，无法恢复'}), 400

    # 还原事件
    events.append(target_entry['event'])
    # 还原被清理的引用
    event_map = {e['id']: e for e in events}
    for ref in target_entry.get('removed_refs', []):
        target = event_map.get(ref['from'])
        if not target:
            continue
        if ref['field'] == 'required_events':
            target.setdefault('required_events', []).extend(ref['values'])
        elif ref['field'] == 'illegal_preceding_id':
            target.setdefault('illegal_preceding_id', []).extend(ref['values'])
        elif ref['field'] == 'choices.next_event':
            for ch in target.get('choices', []):
                if ch.get('text', '') == ref.get('choice_text', '') and ch.get('next_event') is None:
                    ch['next_event'] = event_id
                    break

    # 从回收站移除
    trash = [t for t in trash if t['event']['id'] != event_id]
    save_events(events)
    save_trash(trash)
    return jsonify({'success': True})


@app.route('/api/event/purge/<int:event_id>', methods=['POST'])
def api_purge(event_id):
    """彻底删除回收站中的事件（不可恢复）"""
    trash = load_trash()
    new_trash = [t for t in trash if t['event']['id'] != event_id]
    if len(new_trash) == len(trash):
        return jsonify({'error': '回收站中未找到该事件'}), 404
    save_trash(new_trash)
    return jsonify({'success': True})


@app.route('/api/event/trash/clear', methods=['POST'])
def api_trash_clear():
    """清空回收站"""
    save_trash([])
    return jsonify({'success': True})


# ==================== AI 代理端点 ====================

@app.route('/api/ai/generate', methods=['POST'])
def api_ai_generate():
    """AI 生成事件"""
    data = request.json
    api_config = data.get('api_config', {})
    context = data.get('context', {})

    if not api_config.get('api_key'):
        return jsonify({'error': '请先配置 API Key'}), 400

    result = generate_event(api_config, context)
    return jsonify(result)


@app.route('/api/ai/cache')
def api_ai_cache():
    """查看 AI 生成的事件缓存"""
    cache = load_cache()
    clean = [{k: v for k, v in e.items() if not k.startswith('_')} for e in cache]
    return jsonify({'events': clean, 'count': len(clean)})


@app.route('/api/ai/cache/clear', methods=['POST'])
def api_ai_cache_clear():
    """清空 AI 事件缓存"""
    save_cache([])
    return jsonify({'success': True})


@app.route('/api/ai/cache/import', methods=['POST'])
def api_ai_cache_import():
    """将指定 AI 事件导入到主事件列表"""
    data = request.json
    event_id = data.get('id')
    cache = load_cache()

    for ev in cache:
        ev_id = ev.get('id')
        if ev_id == event_id:
            events = load_events()
            new_ev = {k: v for k, v in ev.items() if not k.startswith('_')}
            new_ev['id'] = max(e['id'] for e in events) + 1 if events else 1001
            events.append(new_ev)
            save_events(events)
            return jsonify({'success': True, 'id': new_ev['id']})

    return jsonify({'error': '事件未找到'}), 404


if __name__ == '__main__':
    print('事件编辑器启动: http://localhost:5000')
    app.run(debug=True, port=5000)