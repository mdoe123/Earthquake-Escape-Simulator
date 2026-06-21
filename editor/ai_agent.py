"""
ai_agent.py - AI 事件生成代理
集成到编辑器调试模式，通过 OpenAI 兼容 API 生成事件
"""

import json
import os
import urllib.request
import urllib.error

# 缓存文件
CACHE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'event', 'ai_generated.json')


def load_cache():
    """加载 AI 生成的事件缓存"""
    if not os.path.exists(CACHE_FILE):
        return []
    try:
        with open(CACHE_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except (json.JSONDecodeError, IOError):
        return []


def save_cache(events):
    """保存 AI 生成的事件到缓存"""
    os.makedirs(os.path.dirname(CACHE_FILE), exist_ok=True)
    with open(CACHE_FILE, 'w', encoding='utf-8') as f:
        json.dump(events, f, ensure_ascii=False, indent=2)


def build_event_schema():
    """返回事件 JSON schema，供 AI 参考"""
    return {
        "id": "自动分配",
        "event": "permanent 或 limited",
        "time": "时间节点（整数）",
        "title": "事件标题",
        "text": "事件描述文本，要有沉浸感，约50-100字",
        "required_events": "前置事件ID列表",
        "illegal_preceding_id": "互斥事件ID列表",
        "achievement": "关联成就ID 或 null",
        "restricted_terrain": "限制地形列表 或 []",
        "restricted_location": "限制地点列表 或 []",
        "call_function": "",
        "choices": [
            {
                "text": "选项描述",
                "effects": {
                    "stamina": "变化值，如 -5",
                    "panic": "变化值，如 +10",
                    "health": "变化值",
                    "life": "变化值",
                    "limb_head_hp": "变化值",
                    "limb_body_hp": "变化值",
                    "limb_leftArm_hp": "变化值",
                    "limb_rightArm_hp": "变化值",
                    "limb_leftLeg_hp": "变化值",
                    "limb_rightLeg_hp": "变化值"
                },
                "next_event": "跳转事件ID 或 null"
            }
        ]
    }


def build_prompt(context, existing_events):
    """根据游戏上下文构建 prompt"""
    existing_summary = "\n".join([
        f"  #{e['id']} {e['title']}（前置: {e.get('required_events', [])}）"
        for e in existing_events[:20]
    ])

    terrain = context.get('terrain', '未知')
    weather = context.get('weather', '未知')
    round_num = context.get('round', 1)
    stats = context.get('stats', {})
    event_history = context.get('eventHistory', [])

    # 事件历史摘要（最多 10 条，含标题和选择）
    history_lines = []
    for h in (event_history or [])[:10]:
        if isinstance(h, dict):
            history_lines.append(f"  - {h.get('title', '?')}: 选择「{h.get('choice', '?')}」")
        else:
            history_lines.append(f"  - {h}")
    history_str = "\n".join(history_lines) if history_lines else "  （无）"

    return f"""你是一个地震灾害逃生模拟器的内容作家。请根据当前游戏状态，生成一个符合格式的 JSON 事件。

【当前游戏状态】
- 回合：第 {round_num} 回合
- 地貌：{terrain}
- 天气：{weather}
- 玩家状态：生命 {stats.get('life', 100)} | 体力 {stats.get('stamina', 100)} | 恐慌 {stats.get('panic', 0)} | 健康 {stats.get('health', 100)}

【事件历史（最近10条）】
{history_str}

【已有事件库（最多20条）】
{existing_summary}

【事件格式要求】
请生成一个 JSON 对象，格式如下：
{json.dumps(build_event_schema(), ensure_ascii=False, indent=2)}

【要求】
1. 事件要符合地震灾后场景，有真实感和沉浸感
2. 根据当前地貌和天气调整事件内容
3. 与事件历史保持剧情连贯，避免重复已有事件
4. 效果数值要合理，单次变化不超过 ±30
5. 每个事件提供 2-3 个选项
6. 不要设置 required_events、illegal_preceding_id、achievement、restricted_terrain、restricted_location、call_function，全部留空或 null
7. next_event 全部设为 null
8. 只返回 JSON，不要有任何其他文字"""


def call_ai_api(api_config, prompt):
    """
    调用 OpenAI 兼容 API
    api_config: { base_url, api_key, model }
    """
    base_url = api_config.get('base_url', 'https://api.openai.com/v1').rstrip('/')
    api_key = api_config.get('api_key', '')
    model = api_config.get('model', 'gpt-3.5-turbo')

    url = f"{base_url}/chat/completions"

    body = json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": "你是一个地震灾害模拟器的事件生成器。只返回 JSON，不要任何解释。"},
            {"role": "user", "content": prompt}
        ],
        "temperature": 0.8,
        "max_tokens": 2000
    }).encode('utf-8')

    req = urllib.request.Request(url, data=body, headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    })

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            result = json.loads(resp.read().decode('utf-8'))
            content = result['choices'][0]['message']['content'].strip()
            return parse_ai_response(content)
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ''
        return {"error": f"API 错误 ({e.code}): {error_body[:200]}"}
    except urllib.error.URLError as e:
        return {"error": f"网络错误: {str(e.reason)}"}
    except Exception as e:
        return {"error": f"未知错误: {str(e)}"}


def parse_ai_response(content):
    """从 AI 返回中提取 JSON"""
    # 尝试直接解析
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        pass

    # 尝试提取 ```json ... ``` 代码块
    import re
    match = re.search(r'```(?:json)?\s*([\s\S]*?)```', content)
    if match:
        try:
            return json.loads(match.group(1).strip())
        except json.JSONDecodeError:
            pass

    # 尝试提取 { ... } 块
    match = re.search(r'\{[\s\S]*\}', content)
    if match:
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            pass

    return {"error": f"无法解析 AI 返回的 JSON: {content[:200]}"}


def validate_event(event):
    """校验 AI 生成的事件是否合法"""
    if not isinstance(event, dict):
        return False, "不是有效的 JSON 对象"
    if 'title' not in event or not event['title']:
        return False, "缺少标题"
    if 'text' not in event or not event['text']:
        return False, "缺少描述文本"
    if 'choices' not in event or not isinstance(event['choices'], list) or len(event['choices']) == 0:
        return False, "缺少选项"
    return True, ""


def sanitize_event(event, next_id):
    """清理 AI 生成的事件，确保格式正确"""
    clean = {
        "id": next_id,
        "event": event.get("event", "limited"),
        "time": int(event.get("time", 1)),
        "title": str(event.get("title", "未命名事件")),
        "text": str(event.get("text", "")),
        "required_events": [],
        "illegal_preceding_id": [],
        "achievement": None,
        "restricted_terrain": [],
        "restricted_location": [],
        "call_function": "",
        "choices": []
    }
    for ch in event.get("choices", [])[:3]:
        effects = {}
        for k, v in (ch.get("effects", {}) or {}).items():
            val = int(v) if v is not None else 0
            if abs(val) <= 30:
                effects[k] = val
        clean["choices"].append({
            "text": str(ch.get("text", "继续")),
            "effects": effects,
            "next_event": None
        })
    return clean


def generate_event(api_config, context):
    """
    主入口：根据上下文生成事件
    1. 先查缓存
    2. 缓存未命中则调 AI API
    3. 校验、清理、保存到缓存
    """
    # 检查缓存
    cache = load_cache()
    terrain = context.get('terrain', '')
    weather = context.get('weather', '')
    round_num = context.get('round', 1)

    for cached in cache:
        if cached.get('_terrain') == terrain and cached.get('_weather') == weather:
            # 随机选一个匹配的
            import random
            import copy
            if random.random() < 0.5:
                ev = copy.deepcopy(cached)
                ev.pop('_terrain', None)
                ev.pop('_weather', None)
                return {"success": True, "event": ev, "from_cache": True}

    # 调 AI API
    # 加载已有事件库，为 AI 提供上下文
    existing_events = []
    try:
        event_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'event', 'event.json')
        with open(event_file, 'r', encoding='utf-8') as f:
            existing_events = json.load(f)
    except Exception:
        pass
    prompt = build_prompt(context, existing_events)
    result = call_ai_api(api_config, prompt)

    if "error" in result:
        return result

    valid, msg = validate_event(result)
    if not valid:
        return {"error": f"AI 生成的事件不合法: {msg}"}

    # 分配 ID
    next_id = max([e.get('id', 0) for e in cache], default=11000) + 1
    clean_event = sanitize_event(result, next_id)
    clean_event['_terrain'] = terrain
    clean_event['_weather'] = weather

    # 存入缓存
    cache.append(clean_event)
    save_cache(cache)

    ev_out = {k: v for k, v in clean_event.items() if not k.startswith('_')}
    return {"success": True, "event": ev_out, "from_cache": False}