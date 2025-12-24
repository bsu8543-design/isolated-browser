const listEl = document.getElementById('list')
const btnAdd = document.getElementById('btn-add')
const btnClear = document.getElementById('btn-clear')

let windows = []
let activeId = null

function renderList() {
  listEl.innerHTML = ''
  windows.forEach(w => {
    const item = document.createElement('div')
    item.className = 'item' + (activeId === w.id ? ' active' : '')

    const title = document.createElement('div')
    title.className = 'title'
    title.textContent = w.name

    const urlInput = document.createElement('input')
    urlInput.className = 'url'
    urlInput.value = w.url
    urlInput.placeholder = '输入 URL 并按回车加载'
    urlInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const url = normalizeUrl(urlInput.value)
        window.api.updateWindow({ id: w.id, url })
      }
    })

    const delBtn = document.createElement('button')
    delBtn.textContent = '删除'
    delBtn.addEventListener('click', async () => {
      await window.api.removeWindow(w.id)
      await refresh()
    })

    item.appendChild(title)
    item.appendChild(urlInput)
    item.appendChild(delBtn)

    item.addEventListener('click', async (e) => {
      const tag = e.target.tagName.toLowerCase()
      if (tag === 'input' || tag === 'button') return
      activeId = w.id
      await window.api.switchWindow(w.id)
      renderList()
    })

    listEl.appendChild(item)
  })
}

function normalizeUrl(input) {
  try {
    const hasProto = /^https?:\/\//i.test(input)
    const u = new URL(hasProto ? input : `https://${input}`)
    return u.toString()
  } catch {
    return 'https://www.google.com'
  }
}

async function refresh() {
  windows = await window.api.listWindows()
  if (!activeId && windows.length) activeId = windows[0].id
  renderList()
}

btnAdd.addEventListener('click', async () => {
  const entry = await window.api.addWindow({ name: '窗口', url: 'https://www.google.com' })
  activeId = entry.id
  await window.api.switchWindow(entry.id)
  await refresh()
})

btnClear.addEventListener('click', async () => {
  if (!activeId) return
  await window.api.clearWindow(activeId)
  alert('已清除该窗口的存储与缓存')
})

refresh()
