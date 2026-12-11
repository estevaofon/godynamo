const AWS_REGIONS = [
  'us-east-1','us-east-2','us-west-1','us-west-2','af-south-1','ap-east-1',
  'ap-south-1','ap-south-2','ap-northeast-1','ap-northeast-2','ap-northeast-3',
  'ap-southeast-1','ap-southeast-2','ap-southeast-3','ap-southeast-4',
  'ca-central-1','eu-central-1','eu-central-2','eu-west-1','eu-west-2','eu-west-3',
  'eu-south-1','eu-south-2','eu-north-1','il-central-1','me-south-1','me-central-1','sa-east-1',
]

const OPERATORS = [
  { op: 'eq', label: '= equals' },
  { op: 'ne', label: '≠ not equals' },
  { op: 'gt', label: '> greater than' },
  { op: 'lt', label: '< less than' },
  { op: 'ge', label: '≥ greater or equal' },
  { op: 'le', label: '≤ less or equal' },
  { op: 'contains', label: '∋ contains' },
  { op: 'not_contains', label: '∌ not contains' },
  { op: 'begins_with', label: '^ begins with' },
  { op: 'exists', label: '∃ exists' },
  { op: 'not_exists', label: '∄ not exists' },
]

const VALUE_OPS = new Set(['eq', 'ne', 'gt', 'lt', 'ge', 'le', 'contains', 'not_contains', 'begins_with'])

const conn = { profile: '', profiles: [], regions: [], tabs: [], activeId: null, nextId: 1 }
let state = null // alias to the active tab object, or null when no tab is open

function newTab(name, region) {
  return {
    id: conn.nextId++, currentTable: name, region,
    loaded: false, status: '', pending: 0, scrollTop: 0, filterOpen: false,
    keys: { partition: '', sort: '' }, indexes: [], schemaRaw: '',
    cursor: '', items: [], rendered: [],
    conditions: [], filterActive: false, filterCount: 0, mode: '', scanned: 0,
    strategy: { mode: '', index: '' }, override: { mode: 'auto', index: '' },
    sort: { column: null, dir: 'asc' },
  }
}

function showEmptyState() {
  hide($('grid-wrap'))
  show($('content-empty'))
  hide($('filter-panel'))
  hide($('filter-strategy'))
  $('pane').classList.add('is-empty')
  $('statusline').classList.remove('busy')
  setStatus('')
  $('mode-badge').textContent = ''
  renderCrumbs()
  ;['schema-btn', 'filter-btn', 'new-item-btn', 'export-json', 'export-csv', 'more-btn', 'table-refresh-btn']
    .forEach((id) => { $(id).disabled = true })
}

function syncToolbar() {
  const ready = !!(state && state.loaded)
  ;['schema-btn', 'filter-btn', 'new-item-btn', 'export-json', 'export-csv']
    .forEach((id) => { $(id).disabled = !ready })
  $('more-btn').disabled = !(state && state.cursor)
  $('table-refresh-btn').disabled = !refreshEnabled(state)
  // The filter button shows whether its panel is open and how many conditions are applied.
  $('filter-btn').classList.toggle('on', !!(state && state.filterOpen))
  $('filter-count').textContent = state && state.filterCount ? String(state.filterCount) : ''
}

// Small DOM builder: el('span', 'name', 'users').
function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

// Status line text; failures are painted as errors.
function setStatus(text) {
  const s = $('status')
  s.textContent = text
  s.classList.toggle('is-error', statusKind(text) === 'error')
}

// Where we are: profile › region › table in the title strip and the window title,
// region › table at the start of the status line.
function renderCrumbs() {
  const crumbs = $('crumbs')
  const path = $('status-path')
  crumbs.innerHTML = ''
  path.innerHTML = ''
  if (conn.profile) crumbs.appendChild(el('span', 'crumb-profile', conn.profile))
  if (!state) { document.title = 'GoDynamo'; return }
  crumbs.appendChild(el('span', 'crumb-sep', '›'))
  crumbs.appendChild(el('span', 'crumb-region', state.region))
  crumbs.appendChild(el('span', 'crumb-sep', '›'))
  crumbs.appendChild(el('span', 'crumb-table', state.currentTable))
  path.appendChild(el('span', 'seg-region', state.region))
  path.appendChild(el('span', 'seg-sep', '›'))
  path.appendChild(el('span', 'seg-table', state.currentTable))
  document.title = state.currentTable + ' · ' + state.region + ' — GoDynamo'
}

// A tab started or finished a request: repaint everything that shows its state dot.
function paintTabState(tab) {
  if (!conn.tabs.includes(tab)) return
  renderTabs()
  if ($('sidebar-msg').classList.contains('hidden')) renderSidebar()
  if (tab.id === conn.activeId) {
    $('statusline').classList.toggle('busy', tabPhase(tab) === 'working')
    $('table-refresh-btn').disabled = !refreshEnabled(tab)
  }
}

let ctxTarget = null

function showContextMenu(x, y, name, region) {
  ctxTarget = { name, region }
  const menu = $('ctx-menu')
  menu.style.left = x + 'px'
  menu.style.top = y + 'px'
  show(menu)
}

function hideContextMenu() { hide($('ctx-menu')) }

function renderTabs() {
  const bar = $('tab-bar')
  bar.innerHTML = ''
  conn.tabs.forEach((t, i) => {
    const tabEl = el('div', 'tab' + (t.id === conn.activeId ? ' active' : ''))
    tabEl.title = t.currentTable + ' · ' + t.region
    tabEl.appendChild(el('span', 'tab-num', String(i + 1)))
    tabEl.appendChild(el('span', 'tab-label', t.currentTable))
    const phase = tabPhase(t)
    if (phase !== 'idle') tabEl.appendChild(el('span', 'dot ' + phase))
    const close = el('button', 'tab-close', '✕')
    close.title = 'Close tab'
    close.addEventListener('click', (e) => { e.stopPropagation(); closeTab(t.id) })
    tabEl.appendChild(close)
    tabEl.addEventListener('click', () => activate(t.id))
    bar.appendChild(tabEl)
  })
  const active = bar.querySelector('.tab.active')
  if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  renderOpenList()
}

const PHASE_ICON = { idle: '✓', working: '⋮', error: '!' }

// The "open" list at the bottom of the sidebar: every tab with its state, in tab order.
function renderOpenList() {
  const ul = $('open-list')
  ul.innerHTML = ''
  if (conn.tabs.length === 0) { hide($('open-section')); return }
  show($('open-section'))
  conn.tabs.forEach((t, i) => {
    const phase = tabPhase(t)
    const li = el('li', t.id === conn.activeId ? 'active' : '')
    li.title = t.currentTable + ' · ' + t.region
    li.appendChild(el('span', 'num', String(i + 1)))
    li.appendChild(el('span', 'state-icon ' + phase, PHASE_ICON[phase]))
    li.appendChild(el('span', 'name', t.currentTable))
    li.appendChild(el('span', 'state', tabStateLabel(t)))
    li.addEventListener('click', () => activate(t.id))
    ul.appendChild(li)
  })
}

function openTable(name, region, opts) {
  const forceNew = !!(opts && opts.forceNew)
  if (!forceNew) {
    const existing = conn.tabs.find((t) => t.currentTable === name && t.region === region)
    if (existing) { activate(existing.id); return }
  }
  const tab = newTab(name, region)
  conn.tabs.push(tab)
  activate(tab.id)
  loadTab(tab)
}

function activate(id) {
  conn.activeId = id
  state = conn.tabs.find((t) => t.id === id) || null
  closeDetail()
  hideContextMenu()
  if (!state) { showEmptyState(); renderTabs(); renderSidebar(); return }
  show($('grid-wrap'))
  hide($('content-empty'))
  $('pane').classList.remove('is-empty')
  $('statusline').classList.toggle('busy', tabPhase(state) === 'working')
  renderCrumbs()
  renderTabs()
  renderSidebar()
  renderFilterRows()
  if (state.filterOpen) show($('filter-panel')); else hide($('filter-panel'))
  renderStrategyBar()
  updateAttrSuggestions()
  renderGrid()
  $('grid-wrap').scrollTop = state.scrollTop
  syncToolbar()
  if (state.loaded) {
    updateStatus()
  } else {
    $('mode-badge').textContent = ''
    setStatus(state.status || 'loading…')
  }
}

async function loadTab(tab) {
  tab.status = 'loading…'
  if (tab.id === conn.activeId) setStatus(tab.status)
  paintTabState(tab)
  try {
    const schema = await window.api.schema(tab.currentTable, tab.region)
    const info = schema.info || {}
    tab.keys = { partition: info.PartitionKey || '', sort: info.SortKey || '' }
    tab.indexes = buildIndexList(info)
    tab.schemaRaw = schema.rawJSON || JSON.stringify(info, null, 2)
    tab.loaded = true
    if (tab.id === conn.activeId) syncToolbar()
    await loadPage(tab, true)
  } catch (err) {
    tab.status = 'Error: ' + err.message
    if (tab.id === conn.activeId) setStatus(tab.status)
    paintTabState(tab)
  }
}

// Reloads the open table from scratch (schema, then the first page), keeping its
// filter, strategy and sort. Also how a tab whose load failed is retried.
function refreshTable() {
  if (!refreshEnabled(state)) return
  loadTab(state)
}

function closeTab(id) {
  const i = conn.tabs.findIndex((t) => t.id === id)
  if (i === -1) return
  conn.tabs.splice(i, 1)
  if (conn.activeId === id) {
    const next = conn.tabs[i] || conn.tabs[i - 1]
    if (next) { activate(next.id) }
    else { conn.activeId = null; state = null; closeDetail(); showEmptyState(); renderTabs(); renderSidebar() }
  } else {
    renderTabs()
    renderSidebar()
  }
}

const $ = (id) => document.getElementById(id)
const show = (el) => el.classList.remove('hidden')
const hide = (el) => el.classList.add('hidden')

function populateRegionPicker() {
  const sel = $('ct-region')
  sel.innerHTML = ''
  AWS_REGIONS.forEach((r) => {
    const opt = document.createElement('option')
    opt.value = r
    opt.textContent = r
    sel.appendChild(opt)
  })
}

function renderProfileSelect(selected) {
  const sel = $('profile-select')
  sel.innerHTML = ''
  conn.profiles.forEach((p) => {
    const opt = document.createElement('option')
    opt.value = p
    opt.textContent = p
    if (p === selected) opt.selected = true
    sel.appendChild(opt)
  })
}

function showSidebarMessage(text, busy) {
  $('table-list').innerHTML = ''
  $('table-count').textContent = ''
  const m = $('sidebar-msg')
  m.textContent = text
  m.classList.toggle('busy', !!busy)
  show(m)
}

async function init() {
  populateRegionPicker()
  try {
    const data = await window.api.listProfiles()
    conn.profiles = data.profiles || []
    if (conn.profiles.length === 0) {
      renderProfileSelect('')
      showSidebarMessage('No AWS profiles found at ~/.aws/credentials')
      return
    }
    const def = conn.profiles.includes(data.default) ? data.default : conn.profiles[0]
    renderProfileSelect(def)
    await discoverInto(def, true)
  } catch (err) {
    showSidebarMessage('Failed to load profiles: ' + err.message)
  }
}

async function discoverInto(profile, resetTabs) {
  conn.profile = profile
  renderCrumbs()
  if (resetTabs) {
    conn.tabs = []
    conn.activeId = null
    state = null
    closeDetail(); hideContextMenu()
    showEmptyState(); renderTabs()
  }
  const wasExpanded = new Set(conn.regions.filter((r) => r.expanded).map((r) => r.region))
  showSidebarMessage('discovering regions…', true)
  try {
    const data = await window.api.discover(profile)
    conn.regions = (data.regions || []).map((r) => ({
      region: r.region,
      tables: r.tables || [],
      expanded: resetTabs ? false : wasExpanded.has(r.region),
    }))
    if (conn.regions.length === 1) conn.regions[0].expanded = true
    if (conn.regions.length === 0) {
      showSidebarMessage('No tables found in any region — check this profile’s credentials, then Refresh (⟳)')
      return
    }
    renderSidebar()
  } catch (err) {
    showSidebarMessage('Discovery failed: ' + err.message)
  }
}

function renderSidebar() {
  hide($('sidebar-msg'))
  const filter = $('table-filter').value.toLowerCase()
  const ul = $('table-list')
  ul.innerHTML = ''
  const sep = ' '
  const activeKey = state ? state.region + sep + state.currentTable : null
  // Open tables carry the state dot of their tab (the most urgent one, if several).
  const openPhase = new Map()
  conn.tabs.forEach((t) => {
    const key = t.region + sep + t.currentTable
    openPhase.set(key, mergePhase(openPhase.get(key), tabPhase(t)))
  })
  let total = 0
  let shown = 0
  conn.regions.forEach((rg) => {
    total += rg.tables.length
    const matches = rg.tables.filter((t) => t.toLowerCase().includes(filter))
    shown += matches.length
    if (filter && matches.length === 0) return
    const expanded = rg.expanded || (filter !== '' && matches.length > 0)

    const head = el('li', 'region-head' + (expanded ? ' expanded' : ''))
    head.appendChild(el('span', 'chev', expanded ? '▾' : '▸'))
    head.appendChild(el('span', 'name', rg.region))
    head.appendChild(el('span', 'count', String(rg.tables.length)))
    head.addEventListener('click', () => { rg.expanded = !expanded; renderSidebar() })
    ul.appendChild(head)
    if (!expanded) return

    matches.forEach((t) => {
      const li = el('li', 'table-row')
      const key = rg.region + sep + t
      if (key === activeKey) li.classList.add('active')
      li.title = t
      li.appendChild(el('span', 'name', t))
      if (openPhase.has(key)) {
        li.classList.add('open')
        li.appendChild(el('span', 'dot ' + openPhase.get(key)))
      }
      li.addEventListener('click', () => openTable(t, rg.region))
      li.addEventListener('contextmenu', (e) => {
        e.preventDefault()
        showContextMenu(e.clientX, e.clientY, t, rg.region)
      })
      ul.appendChild(li)
    })
  })
  $('table-count').textContent = filter ? shown + '/' + total : String(total)
  if (filter && shown === 0) ul.appendChild(el('li', 'muted', 'no table matches'))
}

function pageSize() {
  return parseInt($('page-size').value, 10) || 500
}

function activeConditions(tab) {
  return tab.conditions
    .filter((c) => c.name.trim() !== '' && (!VALUE_OPS.has(c.op) || c.value.trim() !== ''))
    .map((c) => ({ name: c.name, op: c.op, value: c.value }))
}

async function loadPage(tab, reset) {
  const cursor = reset ? '' : tab.cursor
  let inFlight = true                                  // this call's share of tab.pending
  tab.pending++
  paintTabState(tab)
  try {
    let data
    if (tab.filterActive) {
      data = await window.api.query(tab.currentTable, tab.region, {
        conditions: activeConditions(tab),
        limit: pageSize(),
        cursor,
        strategy: tab.override,
      })
      tab.mode = data.mode || ''
      tab.strategy = { mode: data.mode || '', index: data.index || '' }
    } else {
      data = await window.api.scan(tab.currentTable, tab.region, cursor, pageSize())
      tab.mode = ''
    }
    tab.pending--
    inFlight = false
    if (reset) {
      tab.items = []
      tab.scanned = 0
    }
    tab.items = tab.items.concat(data.items || [])
    tab.cursor = data.cursor || ''
    if (tab.filterActive) tab.scanned += data.scannedCount || 0
    tab.status = statusText(tab)
    if (tab.id === conn.activeId) {
      syncToolbar()
      updateStatus()
      renderGrid()
      renderStrategyBar()
      updateAttrSuggestions()
    }
  } catch (err) {
    if (inFlight) tab.pending--
    tab.status = 'Error: ' + err.message
    if (tab.id === conn.activeId) { setStatus(tab.status); syncToolbar() }
  }
  paintTabState(tab)
}

// Summary of what a tab holds: '500 returned · scanned 1200 · more available'.
function statusText(tab) {
  let s = `${tab.items.length} returned`
  if (tab.filterActive) s += ` · scanned ${tab.scanned}`
  if (tab.cursor) s += ' · more available'
  return s
}

function updateStatus() {
  const badge = $('mode-badge')
  badge.textContent = state.filterActive && state.mode ? state.mode.toUpperCase() : ''
  badge.dataset.mode = state.mode || ''
  state.status = statusText(state)
  setStatus(state.status)
}

function renderFilterRows() {
  const wrap = $('filter-rows')
  wrap.innerHTML = ''
  state.conditions.forEach((cond, i) => {
    const row = document.createElement('div')
    row.className = 'filter-row'

    const nameIn = document.createElement('input')
    nameIn.type = 'text'
    nameIn.placeholder = 'attribute'
    nameIn.value = cond.name
    nameIn.setAttribute('list', 'attr-suggestions')
    nameIn.autocomplete = 'off'
    nameIn.addEventListener('input', () => { state.conditions[i].name = nameIn.value })
    nameIn.addEventListener('keydown', filterKeydown)

    const opSel = document.createElement('select')
    OPERATORS.forEach((o) => {
      const opt = document.createElement('option')
      opt.value = o.op
      opt.textContent = o.label
      if (o.op === cond.op) opt.selected = true
      opSel.appendChild(opt)
    })
    opSel.addEventListener('change', () => { state.conditions[i].op = opSel.value })

    const valIn = document.createElement('input')
    valIn.type = 'text'
    valIn.placeholder = 'value'
    valIn.value = cond.value
    valIn.autocomplete = 'off'
    valIn.addEventListener('input', () => { state.conditions[i].value = valIn.value })
    valIn.addEventListener('keydown', filterKeydown)

    const rm = document.createElement('button')
    rm.textContent = '✕'
    rm.className = 'filter-remove'
    rm.title = 'Remove condition'
    rm.addEventListener('click', () => removeCondition(i))

    row.appendChild(nameIn)
    row.appendChild(opSel)
    row.appendChild(valIn)
    row.appendChild(rm)
    wrap.appendChild(row)
  })
}

function addCondition() {
  state.conditions.push({ name: '', op: 'eq', value: '' })
  renderFilterRows()
}

function removeCondition(i) {
  state.conditions.splice(i, 1)
  renderFilterRows()
}

function toggleFilter() {
  const panel = $('filter-panel')
  if (panel.classList.contains('hidden')) {
    if (state.conditions.length === 0) addCondition()
    show(panel)
    state.filterOpen = true
  } else {
    hide(panel)
    state.filterOpen = false
  }
  syncToolbar()
}

async function applyFilter() {
  state.filterCount = activeConditions(state).length  // as applied, not as being edited
  state.filterActive = state.filterCount > 0
  state.override = { mode: 'auto', index: '' }
  state.cursor = ''
  await loadPage(state, true)
}

async function clearFilter() {
  state.conditions = []
  state.filterActive = false
  state.filterCount = 0
  state.override = { mode: 'auto', index: '' }
  renderFilterRows()
  hide($('filter-strategy'))
  state.cursor = ''
  await loadPage(state, true)
}

function filterKeydown(e) {
  if (e.key === 'Enter') {
    e.preventDefault()
    applyFilter()
  }
}

function buildIndexList(info) {
  const list = []
  if (info.PartitionKey) {
    list.push({ name: '', kind: 'table', pk: info.PartitionKey, sk: info.SortKey || '' })
  }
  ;(info.GSIs || []).forEach((g) => {
    list.push({ name: g.Name, kind: 'gsi', pk: g.PartitionKey || '', sk: g.SortKey || '' })
  })
  ;(info.LSIs || []).forEach((l) => {
    list.push({ name: l.Name, kind: 'lsi', pk: l.PartitionKey || '', sk: l.SortKey || '' })
  })
  return list
}

function updateAttrSuggestions() {
  const names = new Set()
  state.indexes.forEach((ix) => {
    if (ix.pk) names.add(ix.pk)
    if (ix.sk) names.add(ix.sk)
  })
  state.items.forEach((it) => Object.keys(it).forEach((k) => names.add(k)))
  const dl = $('attr-suggestions')
  dl.innerHTML = ''
  ;[...names].sort().forEach((n) => {
    const opt = document.createElement('option')
    opt.value = n
    dl.appendChild(opt)
  })
}

const DATE_NAME_RE = /(_at$|date|time|timestamp|created|updated|modified)/i
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}/

function isDateColumn(col) {
  if (DATE_NAME_RE.test(col)) return true
  let sawValue = false
  for (const it of state.items) {
    const v = it[col]
    if (v === null || v === undefined || v === '') continue
    sawValue = true
    if (typeof v !== 'string' || !ISO_DATE_RE.test(v)) return false
  }
  return sawValue
}

function firstDirFor(col) {
  return isDateColumn(col) ? 'desc' : 'asc'
}

function onHeaderClick(col) {
  if (state.sort.column === col) {
    state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc'
  } else {
    state.sort.column = col
    state.sort.dir = firstDirFor(col)
  }
  renderGrid()
}

function compareValues(a, b, dateCol) {
  // Callers (sortedItems) handle missing/null; a and b are present values here.
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (dateCol) {
    const at = Date.parse(a), bt = Date.parse(b)
    if (!isNaN(at) && !isNaN(bt)) return at - bt
  }
  return String(cellText(a)).localeCompare(String(cellText(b)))
}

function sortedItems() {
  const col = state.sort.column
  const dateCol = isDateColumn(col)
  const sign = state.sort.dir === 'asc' ? 1 : -1
  return state.items.slice().sort((x, y) => {
    const a = x[col], b = y[col]
    const am = a === null || a === undefined || a === ''
    const bm = b === null || b === undefined || b === ''
    if (am && bm) return 0
    if (am) return 1   // missing always sorts last, regardless of direction
    if (bm) return -1
    return compareValues(a, b, dateCol) * sign
  })
}

function strategyTarget() {
  if (state.strategy.mode === 'scan') return { kind: 'scan' }
  if (state.strategy.index) return { kind: 'gsi', name: state.strategy.index }
  return { kind: 'table' }
}

function viableIndexes() {
  const eqAttrs = new Set(
    activeConditions(state).filter((c) => c.op === 'eq').map((c) => c.name)
  )
  return state.indexes.filter((ix) => (ix.kind === 'table' || ix.kind === 'gsi') && ix.pk && eqAttrs.has(ix.pk))
}

function renderStrategyBar() {
  const bar = $('filter-strategy')
  if (!state.filterActive || !state.strategy.mode) {
    hide(bar)
    return
  }
  bar.innerHTML = ''
  const target = strategyTarget()
  const label = el('span', 'strategy-label')
  label.appendChild(el('span', '', 'strategy'))
  if (target.kind === 'scan') {
    label.appendChild(el('span', 'v scan', 'SCAN'))
  } else {
    label.appendChild(el('span', 'v query', 'QUERY'))
    label.appendChild(el('span', '', target.kind === 'gsi' ? 'index' : 'on'))
    label.appendChild(el('span', 'v', target.kind === 'gsi' ? target.name : 'table'))
  }
  if (state.override.mode === 'auto') label.appendChild(el('span', '', '(auto)'))
  bar.appendChild(label)

  const addBtn = (caption, override) => {
    const b = document.createElement('button')
    b.className = 'strategy-override'
    b.textContent = caption
    b.addEventListener('click', () => {
      state.override = override
      state.cursor = ''
      loadPage(state, true)
    })
    bar.appendChild(b)
  }

  viableIndexes().forEach((ix) => {
    if (ix.kind === 'gsi' && target.name !== ix.name) {
      addBtn('use ' + ix.name + ' instead', { mode: 'query', index: ix.name })
    }
    if (ix.kind === 'table' && target.kind !== 'table') {
      addBtn('use table instead', { mode: 'query', index: '' })
    }
  })
  if (target.kind !== 'scan') {
    addBtn('use scan instead', { mode: 'scan', index: '' })
  }
  show(bar)
}

function columnOrder() {
  const cols = new Set()
  state.items.forEach((it) => Object.keys(it).forEach((k) => cols.add(k)))
  const { partition, sort } = state.keys
  const ordered = []
  if (partition && cols.has(partition)) { ordered.push(partition); cols.delete(partition) }
  if (sort && cols.has(sort)) { ordered.push(sort); cols.delete(sort) }
  return ordered.concat([...cols].sort())
}

function cellText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function renderGrid() {
  const cols = columnOrder()
  const thead = $('grid').querySelector('thead')
  const tbody = $('grid').querySelector('tbody')
  thead.innerHTML = ''
  tbody.innerHTML = ''

  const view = (state.sort.column && cols.includes(state.sort.column)) ? sortedItems() : state.items
  state.rendered = view

  // Each row is: a line-number gutter, the columns, and a filler that takes the spare
  // width so the columns stay packed to the left like a terminal table.
  const { partition, sort } = state.keys
  const hr = document.createElement('tr')
  if (cols.length) hr.appendChild(el('th', 'gutter', '#'))
  cols.forEach((c) => {
    const th = el('th', 'sortable', c)
    const role = c === partition ? 'pk' : c === sort ? 'sk' : ''
    if (role) {
      th.classList.add('key')
      th.appendChild(el('span', 'key-tag', role))
    }
    if (state.sort.column === c) {
      th.classList.add('sorted')
      th.appendChild(el('span', 'sort-arrow', state.sort.dir === 'asc' ? '▲' : '▼'))
    }
    th.addEventListener('click', () => onHeaderClick(c))
    hr.appendChild(th)
  })
  if (cols.length) hr.appendChild(el('th', 'fill'))
  thead.appendChild(hr)

  view.forEach((item, idx) => {
    const tr = document.createElement('tr')
    tr.appendChild(el('td', 'gutter', String(idx + 1)))
    cols.forEach((c) => {
      const text = cellText(item[c])
      const td = el('td', '', text.length > 80 ? text.slice(0, 77) + '…' : text)
      const kind = cellKind(item[c])
      if (kind) td.classList.add('t-' + kind)
      if (c === partition || c === sort) td.classList.add('key')
      tr.appendChild(td)
    })
    tr.appendChild(el('td', 'fill'))
    tr.addEventListener('click', () => showItem(idx))
    tbody.appendChild(tr)
  })

  if (view.length === 0 && state.loaded && state.pending === 0 && statusKind(state.status) !== 'error') {
    const tr = el('tr', 'grid-empty')
    const td = el('td', '', state.filterActive ? 'no items match this filter' : 'no items in this table')
    td.colSpan = cols.length + 2
    tr.appendChild(td)
    tbody.appendChild(tr)
  }
}

// --- The item window: one JSON editor for an item, a new item or the schema ---
// CodeMirror when the bundle is present, a plain <textarea> otherwise.
// What the window is showing. `gen` changes every time it opens or closes, so a
// save/delete that answers late can tell its window is gone; `tab` and `item` are
// what was opened, so a write never targets whatever happens to be current.
const detail = {
  mode: 'schema',                                      // 'item' | 'new' | 'schema' (see detailActions)
  gen: 0, tab: null, item: null, opened: '', busy: false,
  escArmed: false,                                     // Esc was pressed once over unsaved edits
}
let cmEditor = null
let editorFallback = null
function getEditor() {
  if (cmEditor) return cmEditor
  if (window.CM) { cmEditor = window.CM.createEditor({ parent: $('detail-body'), onChange: onDetailEdit }) }
  return cmEditor
}
function fallbackEditor() {
  if (!editorFallback) {
    editorFallback = document.createElement('textarea')
    editorFallback.id = 'detail-text'
    editorFallback.spellcheck = false
    editorFallback.addEventListener('input', onDetailEdit)
    $('detail-body').appendChild(editorFallback)
  }
  return editorFallback
}
function getDetailText() {
  const ed = getEditor()
  return ed ? ed.getValue() : fallbackEditor().value
}
function setDetailText(text, readOnly) {
  const ed = getEditor()
  if (ed) {
    ed.setValue(text)
    ed.setReadOnly(readOnly)
  } else {
    fallbackEditor().value = text
    fallbackEditor().readOnly = readOnly
  }
}
function focusDetailText() {
  const ed = getEditor()
  if (ed) ed.focus(); else fallbackEditor().focus()
}

// Find state of the item window: every match of the current term plus the one the
// view is parked on (-1 = none).
const detailFind = { matches: [], idx: -1 }

// The Find term changed: recompute the matches and jump to the first one.
function renderDetailBody() {
  detailFind.matches = findMatches(getDetailText(), $('detail-search').value)
  detailFind.idx = detailFind.matches.length ? 0 : -1
  paintDetailFind(true)
}

// The text was edited: recompute the matches but stay where the user is typing.
function onDetailEdit() {
  if (detail.escArmed) {                               // kept editing: withdraw the discard warning
    detail.escArmed = false
    $('detail-error').textContent = ''
  }
  syncDetailButtons()
  detailFind.matches = findMatches(getDetailText(), $('detail-search').value)
  detailFind.idx = keepMatch(detailFind.idx, detailFind.matches.length)
  paintDetailFind(false)
}

// Moves to the next (dir = 1) / previous (dir = -1) match, wrapping around.
function stepDetailFind(dir) {
  if (!detailFind.matches.length) return
  detailFind.idx = stepMatch(detailFind.idx, detailFind.matches.length, dir)
  paintDetailFind(true)
  if (!getEditor()) {                                  // fallback: no marks, select the match instead
    const m = detailFind.matches[detailFind.idx]
    fallbackEditor().focus()
    fallbackEditor().setSelectionRange(m.from, m.to)
  }
}

// Highlights the matches and updates the counter; with `scroll`, reveals the current one.
function paintDetailFind(scroll) {
  const { matches, idx } = detailFind
  $('detail-matches').textContent = matchLabel($('detail-search').value, idx, matches.length)
  $('detail-prev').disabled = $('detail-next').disabled = matches.length === 0
  const ed = getEditor()
  if (ed) ed.setMatches(matches, idx, scroll)
}

function onDetailSearchKey(e) {
  if (e.key !== 'Enter') return
  e.preventDefault()
  stepDetailFind(e.shiftKey ? -1 : 1)
}

// While the item window is the top-most layer: Ctrl/Cmd+F focuses Find, F3 / Shift+F3 navigate.
function onDetailShortcut(e) {
  if ($('detail').classList.contains('hidden')) return
  if (!$('confirm').classList.contains('hidden')) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault()
    $('detail-search').focus()
    $('detail-search').select()
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    saveDetail()
  } else if (e.key === 'F3') {
    e.preventDefault()
    stepDetailFind(e.shiftKey ? -1 : 1)
  }
}

// Save needs an edit to save and no request in flight; Delete only the latter.
function syncDetailButtons() {
  $('detail-save').disabled = !saveEnabled(detail.mode, detail.opened, getDetailText(), detail.busy)
  $('detail-delete').disabled = detail.busy
}

function setDetailBusy(busy) {
  detail.busy = busy
  syncDetailButtons()
}

function openDetail(title, text, mode, item) {
  const actions = detailActions(mode)
  Object.assign(detail, { mode, gen: detail.gen + 1, tab: state, item: item || null, busy: false, escArmed: false })
  $('detail-title').textContent = title
  $('detail-search').value = ''
  $('detail-error').textContent = ''
  show($('detail'))                                    // show first so CM mounts visible
  setDetailText(text, !actions.editable)
  detail.opened = getDetailText()
  if (actions.save) show($('detail-save')); else hide($('detail-save'))
  if (actions.del) show($('detail-delete')); else hide($('detail-delete'))
  syncDetailButtons()
  renderDetailBody()
  if (actions.editable) focusDetailText()
}

// Closes the window (discarding edits) together with its delete confirmation.
function closeDetail() {
  detail.gen++
  hide($('detail'))
  hide($('confirm'))
}

// Esc on the item window. Unlike the close button it never discards edits at the first
// press: an edited item asks for a second Esc.
function escapeDetail() {
  const dirty = detailActions(detail.mode).editable && getDetailText() !== detail.opened
  if (dirty && !detail.escArmed) {
    detail.escArmed = true
    $('detail-error').textContent = 'Unsaved changes — press Esc again to discard them.'
    return
  }
  closeDetail()
}

// A save/delete failed: tell the user in the window it came from, or in the status
// line when that window is already gone.
function reportDetailError(gen, tab, inWindow, inStatus) {
  if (gen === detail.gen) {
    setDetailBusy(false)
    $('detail-error').textContent = inWindow
    return
  }
  tab.status = inStatus
  if (tab.id === conn.activeId) setStatus(inStatus)
  paintTabState(tab)
}

function showItem(idx) {
  const item = state.rendered[idx]
  openDetail('item · ' + state.currentTable, JSON.stringify(item, null, 2), 'item', item)
}

function openNewItem() {
  openDetail('new item · ' + state.currentTable, JSON.stringify(buildItemTemplate(state.keys), null, 2), 'new')
}

function showSchema() {
  openDetail('schema · ' + state.currentTable, state.schemaRaw || '', 'schema')
}

function copyDetail() {
  const btn = $('detail-copy')
  const flash = (label) => {
    clearTimeout(btn._restoreTimer)
    btn.textContent = label
    btn._restoreTimer = setTimeout(() => { btn.textContent = 'copy' }, 1200)
  }
  navigator.clipboard.writeText(getDetailText())
    .then(() => flash('copied!'))
    .catch(() => flash('copy failed'))
}

function csvEscape(s) {
  if (/[",\n\r]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"'
  }
  return s
}

function buildCSV() {
  const cols = columnOrder()
  const lines = [cols.map(csvEscape).join(',')]
  state.items.forEach((item) => {
    lines.push(cols.map((c) => csvEscape(cellText(item[c]))).join(','))
  })
  return lines.join('\r\n')
}

async function exportJSON() {
  if (!state.currentTable) return
  try {
    await window.api.exportFile(state.currentTable + '.json', JSON.stringify(state.items, null, 2))
  } catch (err) {
    setStatus('Export failed: ' + err.message)
  }
}

async function exportCSV() {
  if (!state.currentTable) return
  try {
    await window.api.exportFile(state.currentTable + '.csv', buildCSV())
  } catch (err) {
    setStatus('Export failed: ' + err.message)
  }
}

// The only place an edit reaches DynamoDB: Save in the item window.
async function saveDetail() {
  const text = getDetailText()
  if (!saveEnabled(detail.mode, detail.opened, text, detail.busy)) return
  try {
    JSON.parse(text)
  } catch (e) {
    $('detail-error').textContent = 'Invalid JSON: ' + e.message
    return
  }
  const { gen, tab } = detail
  detail.escArmed = false
  $('detail-error').textContent = ''
  setDetailBusy(true)
  try {
    await window.api.saveItem(tab.currentTable, tab.region, text)
  } catch (err) {
    reportDetailError(gen, tab, err.message, 'Save failed: ' + err.message)
    return
  }
  if (gen === detail.gen) closeDetail()
  if (conn.tabs.includes(tab)) await loadPage(tab, true)
}

function confirmDelete() {
  if (!detailActions(detail.mode).del || !detail.item || detail.busy) return
  $('confirm-text').textContent = 'Delete this item? This cannot be undone.'
  show($('confirm'))
}

// Deletes the item as it was opened; unsaved edits in the window are ignored.
async function doDelete() {
  hide($('confirm'))
  if ($('detail').classList.contains('hidden')) return
  if (!detailActions(detail.mode).del || !detail.item || detail.busy) return
  const { gen, tab, item } = detail
  setDetailBusy(true)
  try {
    await window.api.deleteItem(tab.currentTable, tab.region, JSON.stringify(item))
  } catch (err) {
    reportDetailError(gen, tab, 'Error: ' + err.message, 'Delete failed: ' + err.message)
    return
  }
  if (gen === detail.gen) closeDetail()
  if (conn.tabs.includes(tab)) await loadPage(tab, true)
}

function openCreateTable() {
  $('ct-name').value = ''
  $('ct-pk').value = ''
  $('ct-pktype').value = 'S'
  $('ct-sk').value = ''
  $('ct-sktype').value = 'S'
  $('ct-billing').value = 'PAY_PER_REQUEST'
  $('ct-rcu').value = '5'
  $('ct-wcu').value = '5'
  const defRegion = (state && state.region) || (conn.regions[0] && conn.regions[0].region) || AWS_REGIONS[0]
  $('ct-region').value = defRegion
  $('ct-error').textContent = ''
  syncCapacityFields()
  show($('createtable'))
  $('ct-name').focus()
}

// Read/write capacity only applies to provisioned billing.
function syncCapacityFields() {
  document.querySelector('.ct-form').classList.toggle('provisioned', $('ct-billing').value === 'PROVISIONED')
}

function overlayOpen() {
  return ['detail', 'createtable', 'confirm'].some((id) => !$(id).classList.contains('hidden'))
}

// Esc closes the top-most layer; F5 or Ctrl+R refreshes the open table and Alt+1…9
// switches tabs, both only when no window is open.
function onGlobalKey(e) {
  if (e.key === 'Escape') {
    if (!$('ctx-menu').classList.contains('hidden')) { hideContextMenu(); return }
    if (!$('confirm').classList.contains('hidden')) { hide($('confirm')); return }
    if (!$('createtable').classList.contains('hidden')) { hide($('createtable')); return }
    // The editor may have used this Esc itself (e.g. to drop extra cursors).
    if (!$('detail').classList.contains('hidden') && !e.defaultPrevented) escapeDetail()
    return
  }
  const mods = e.altKey || e.shiftKey
  const ctrlR = (e.ctrlKey || e.metaKey) && !mods && e.key.toLowerCase() === 'r'
  if ((e.key === 'F5' && !mods && !e.ctrlKey && !e.metaKey) || ctrlR) {
    e.preventDefault()                                 // never reload the window itself: that drops every tab
    if (!overlayOpen()) refreshTable()
    return
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key) && !overlayOpen()) {
    const tab = conn.tabs[Number(e.key) - 1]
    if (tab) {
      e.preventDefault()
      activate(tab.id)
    }
  }
}

async function submitCreateTable() {
  const region = $('ct-region').value
  const form = {
    name: $('ct-name').value.trim(),
    pk: $('ct-pk').value.trim(),
    pkType: $('ct-pktype').value,
    sk: $('ct-sk').value.trim(),
    skType: $('ct-sktype').value,
    billingMode: $('ct-billing').value,
    rcu: parseInt($('ct-rcu').value, 10) || 0,
    wcu: parseInt($('ct-wcu').value, 10) || 0,
  }
  if (!form.name || !form.pk) {
    $('ct-error').textContent = 'Table name and partition key are required.'
    return
  }
  $('ct-error').textContent = ''
  $('ct-create').disabled = true
  try {
    await window.api.createTable(form, region)
    hide($('createtable'))
    await discoverInto(conn.profile, false)
  } catch (err) {
    $('ct-error').textContent = err.message
  } finally {
    $('ct-create').disabled = false
  }
}

window.addEventListener('DOMContentLoaded', () => {
  $('table-filter').addEventListener('input', renderSidebar)
  // The tab bar has no scrollbar: the wheel scrolls it sideways.
  $('tab-bar').addEventListener('wheel', (e) => {
    if (!e.deltaY || e.shiftKey) return
    e.preventDefault()
    $('tab-bar').scrollLeft += e.deltaY
  }, { passive: false })
  $('profile-select').addEventListener('change', (e) => discoverInto(e.target.value, true))
  $('refresh-btn').addEventListener('click', () => { if (conn.profile) discoverInto(conn.profile, false) })
  $('schema-btn').addEventListener('click', showSchema)
  $('table-refresh-btn').addEventListener('click', refreshTable)
  $('filter-btn').addEventListener('click', toggleFilter)
  $('filter-add').addEventListener('click', addCondition)
  $('filter-apply').addEventListener('click', applyFilter)
  $('filter-clear').addEventListener('click', clearFilter)
  $('more-btn').addEventListener('click', () => loadPage(state, false))
  $('page-size').addEventListener('change', () => { if (state) loadPage(state, true) })
  $('grid-wrap').addEventListener('scroll', () => { if (state) state.scrollTop = $('grid-wrap').scrollTop })
  $('detail-close').addEventListener('click', closeDetail)
  $('detail-search').addEventListener('input', renderDetailBody)
  $('detail-search').addEventListener('keydown', onDetailSearchKey)
  $('detail-prev').addEventListener('click', () => stepDetailFind(-1))
  $('detail-next').addEventListener('click', () => stepDetailFind(1))
  document.addEventListener('keydown', onDetailShortcut)
  $('detail-copy').addEventListener('click', copyDetail)
  $('new-item-btn').addEventListener('click', openNewItem)
  $('create-table-btn').addEventListener('click', openCreateTable)
  $('export-json').addEventListener('click', exportJSON)
  $('export-csv').addEventListener('click', exportCSV)
  $('detail-delete').addEventListener('click', confirmDelete)
  $('detail-save').addEventListener('click', saveDetail)
  $('ct-close').addEventListener('click', () => hide($('createtable')))
  $('ct-create').addEventListener('click', submitCreateTable)
  $('ct-billing').addEventListener('change', syncCapacityFields)
  document.querySelector('.ct-form').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault()
      submitCreateTable()
    }
  })
  $('confirm-no').addEventListener('click', () => hide($('confirm')))
  $('confirm-yes').addEventListener('click', doDelete)
  $('ctx-open-new').addEventListener('click', () => {
    if (ctxTarget) openTable(ctxTarget.name, ctxTarget.region, { forceNew: true })
    hideContextMenu()
  })
  document.addEventListener('click', (e) => {
    if (!$('ctx-menu').contains(e.target)) hideContextMenu()
  })
  document.addEventListener('scroll', hideContextMenu, true)
  document.addEventListener('keydown', onGlobalKey)
  init()
})
