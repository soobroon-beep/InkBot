/* INKBOT · tus propias IAs con llave (Claude, ChatGPT, Gemini, Grok, Groq, OpenRouter).
   Aquí solo está la parte que habla con cada servicio. La llave va directo de tu aparato a esa IA, sin pasar por otro servidor.
   Guardarla y decidir cuándo se usa vive en index.html (INKAI): por defecto SIEMPRE se usa la gratis. Basado en mis-llaves.js de Mi IA. */
(function (root) {
  'use strict';
  const PROV = {
    claude: {name: 'Claude', kind: 'claude'},
    openai: {name: 'ChatGPT', kind: 'openai'},
    gemini: {name: 'Gemini', kind: 'gemini'},
    grok: {name: 'Grok', kind: 'compat', base: 'https://api.x.ai/v1'},
    groq: {name: 'Groq', kind: 'compat', base: 'https://api.groq.com/openai/v1'},
    openrouter: {name: 'OpenRouter', kind: 'compat', base: 'https://openrouter.ai/api/v1'}
  };
  const OA = 'https://api.openai.com/v1', AN = 'https://api.anthropic.com/v1', GE = 'https://generativelanguage.googleapis.com/v1beta';
  const NOT_TEXT = /embed|whisper|tts|audio|realtime|transcri|image|imagen|imagine|veo|dall-e|sora|moderation|guard|orpheus|aqa|live|lyria|robotics|computer-use|deep-research|instruct|babbage|davinci|video|music|codex|coder|-build|search/i;
  const MSG = {auth: 'la llave no es válida o fue borrada', credit: 'esa cuenta no tiene saldo', rate: 'llegó a su límite por ahora', model: 'ese modelo no está disponible con tu llave', net: 'no hubo conexión con el servicio', empty: 'contestó vacío', other: 'el servicio falló'};
  class KeyError extends Error { constructor(kind, detail, status) { super(MSG[kind] || MSG.other); this.kind = kind; this.detail = detail || ''; this.status = status || 0; } }
  function kindOf(status, t) {
    if (status === 402 || /credit balance|insufficient_quota|insufficient credits|exceeded your current quota|billing|used all available credits/i.test(t) && !/free_tier|per ?minute|per ?day/i.test(t)) return 'credit';
    if (status === 401 || status === 403 || /api key not valid|(invalid|incorrect).{0,12}api.?key|API_KEY_INVALID/i.test(t)) return 'auth';
    return status === 429 ? 'rate' : status === 404 || status === 400 ? 'model' : 'other';
  }
  async function http(url, o, ms) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 20000); let r, raw;
    try { r = await fetch(url, Object.assign({signal: c.signal}, o)); raw = await r.text(); } catch (e) { throw new KeyError('net'); } finally { clearTimeout(t); }
    let j = null; try { j = JSON.parse(raw); } catch (e) {}
    if (!r.ok) { const e = j && (Array.isArray(j) ? j[0] : j).error, d = String((e && (e.message || e)) || raw || '').slice(0, 300); throw new KeyError(kindOf(r.status, d + ' ' + ((e && (e.code || e.type || e.status)) || (j && j.code) || '')), d, r.status); }
    if (!j) throw new KeyError('other'); return j;
  }
  const heads = (p, key) => p.kind === 'claude' ? {'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'} : p.kind === 'gemini' ? {'x-goog-api-key': key} : {authorization: 'Bearer ' + key};

  /* Modelos de texto que puede usar esa llave. También comprueba que la llave sea buena, y no gasta saldo. */
  async function models(id, key) {
    const p = PROV[id], h = {headers: heads(p, key)}; let out = [];
    if (p.kind === 'claude') out = ((await http(AN + '/models?limit=1000', h)).data || []).map(m => ({id: m.id, name: m.display_name || m.id}));
    else if (p.kind === 'gemini') out = ((await http(GE + '/models?pageSize=1000', h)).models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => ({id: String(m.name).replace(/^models\//, ''), name: m.displayName || m.name})).filter(m => /^gem/.test(m.id) && !NOT_TEXT.test(m.id)).reverse();
    else if (p.kind === 'openai') {
      const all = ((await http(OA + '/models', h)).data || []).filter(m => /^(gpt-|chatgpt-|o\d)/.test(m.id) && !NOT_TEXT.test(m.id)).sort((a, b) => (b.created || 0) - (a.created || 0)), ids = new Set(all.map(m => m.id));
      out = all.filter(m => !ids.has(m.id.replace(/-\d{4}-\d{2}-\d{2}$/, '')) || !/-\d{4}-\d{2}-\d{2}$/.test(m.id)).map(m => ({id: m.id, name: m.id.replace(/^gpt-/, 'GPT-')}));
    } else {
      if (id === 'openrouter') await http(p.base + '/key', h); // su lista es pública: la llave se comprueba aparte
      out = ((await http(p.base + '/models', h)).data || []).filter(m => !NOT_TEXT.test(m.id.replace(/instruct/gi, '')) && m.active !== false).map(m => ({id: m.id, name: m.name || m.id.split('/').pop()}));
    }
    if (!out.length) throw new KeyError('model', 'La llave no tiene modelos de texto'); return out;
  }
  /* Modelo sugerido: el intermedio de cada marca (buen español sin ser el más caro). '' = que la app elija entre los gratis de ese servicio. */
  function suggest(id, list) {
    const ver = re => list.map(m => { const x = re.exec(m.id); return x && {id: m.id, v: parseFloat(x[1]) || 0}; }).filter(Boolean).sort((a, b) => b.v - a.v)[0];
    if (id === 'groq' || id === 'openrouter') return '';
    const hit = id === 'claude' ? list.find(m => /sonnet/i.test(m.id)) : id === 'openai' ? ver(/^gpt-(\d+(?:\.\d+)?)$/) : id === 'gemini' ? ver(/^gemini-(\d+(?:\.\d+)?)-flash$/) || list.find(m => /flash/.test(m.id) && !/lite/.test(m.id)) : ver(/^grok-(\d+(?:\.\d+)?)$/);
    return (hit || list[0]).id;
  }

  const noLow = new Set(); // modelos que no aceptan «pensar poco»
  async function chat(id, key, model, system, user, o) {
    o = o || {}; const p = PROV[id], max = o.max || 8192; // es tope, no gasto: varios modelos «piensan» y eso cuenta en el límite
    const post = (url, body) => http(url, {method: 'POST', headers: Object.assign({'content-type': 'application/json'}, heads(p, key)), body: JSON.stringify(body)}, o.timeout || 60000);
    // «pensar poco» = responde antes y gasta menos; si el modelo no lo acepta, se repite sin eso
    const low = async (url, body, extra) => {
      if (noLow.has(id + model)) return post(url, body);
      try { return await post(url, Object.assign({}, body, extra)); } catch (e) { if (e.status !== 400 && e.status !== 422 || !/reason|effort/i.test(e.detail)) throw e; noLow.add(id + model); return post(url, body); }
    };
    const pics = (o.images || []).map(d => ({url: d, mime: (/^data:([^;]+)/.exec(d) || [])[1] || 'image/jpeg', b64: d.split(',')[1]}));
    const say = (txt, pic) => pics.length ? [txt].concat(pics.map(pic)) : user;
    let text = '';
    if (p.kind === 'claude') text = ((await post(AN + '/messages', {model, max_tokens: max, system, messages: [{role: 'user', content: say({type: 'text', text: user}, x => ({type: 'image', source: {type: 'base64', media_type: x.mime, data: x.b64}}))}]})).content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    else if (p.kind === 'gemini') { const c = ((await post(`${GE}/models/${encodeURIComponent(model)}:generateContent`, {systemInstruction: {parts: [{text: system}]}, contents: [{role: 'user', parts: [{text: user}].concat(pics.map(x => ({inlineData: {mimeType: x.mime, data: x.b64}})))}], generationConfig: Object.assign({maxOutputTokens: max}, o.json ? {responseMimeType: 'application/json'} : {})})).candidates || [])[0]; text = ((c && c.content && c.content.parts) || []).filter(x => !x.thought).map(x => x.text || '').join(''); }
    else if (p.kind === 'openai') text = ((await low(OA + '/responses', {model, instructions: system, input: [{role: 'user', content: say({type: 'input_text', text: user}, x => ({type: 'input_image', image_url: x.url}))}], max_output_tokens: max, store: false}, {reasoning: {effort: 'low'}})).output || []).filter(x => x.type === 'message').flatMap(x => x.content || []).map(x => x.text || '').join('');
    else { const c = ((await low(p.base + '/chat/completions', {model, messages: [{role: 'system', content: system}, {role: 'user', content: say({type: 'text', text: user}, x => ({type: 'image_url', image_url: {url: x.url}}))}], max_tokens: max}, id === 'grok' ? {reasoning_effort: 'low'} : {})).choices || [])[0]; text = String((c && c.message && c.message.content) || '').replace(/<think>[\s\S]*?<\/think>/g, ''); }
    text = text.trim(); if (!text) throw new KeyError('empty'); return text;
  }
  root.MisLlaves = {PROV, models, suggest, chat};
})(window);
