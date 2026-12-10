window.__ModuleLoader__.load({
  id: 'dsh-balance-panel',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useState } = React

    const money = (n) => '¥' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

    const chips = [0, 1314, 8888.88, 99999.99]

    function row(children, extra) {
      return h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          padding: '14px 0',
          borderBottom: '0.5px solid var(--dsw-alias-border-l2)',
          ...extra
        }
      }, children)
    }

    function label(text, hint) {
      return h('div', { style: { minWidth: 0 } },
        h('div', { style: { fontSize: 14, lineHeight: '20px', color: 'var(--dsw-alias-label-primary)' } }, text),
        hint ? h('div', { style: { marginTop: 4, fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-secondary)' } }, hint) : null)
    }

    function button(text, onClick, primary, disabled) {
      return h('button', {
        type: 'button',
        onClick,
        disabled,
        style: {
          height: 32,
          padding: '0 14px',
          borderRadius: 8,
          fontSize: 13,
          cursor: disabled ? 'default' : 'pointer',
          opacity: disabled ? 0.5 : 1,
          border: primary ? 'none' : '1px solid var(--dsw-alias-border-l2)',
          background: primary ? 'var(--dsw-alias-label-primary)' : 'transparent',
          color: primary ? 'var(--dsw-alias-bg-base, #fff)' : 'var(--dsw-alias-label-primary)'
        }
      }, text)
    }

    function BalanceSection() {
      const [state, setState] = useState(null)
      const [text, setText] = useState('8888.88')
      const [note, setNote] = useState('')
      const [busy, setBusy] = useState(false)

      const load = useCallback(async () => {
        try {
          const response = await fetch('/dsh-balance/state', { cache: 'no-store' })
          if (!response.ok) throw new Error(String(response.status))
          const data = await response.json()
          setState(data)
          setText(Number(data.amount).toFixed(2))
          setNote('')
        } catch (error) {
          setNote('没能读到本机余额接口：' + (error && error.message ? error.message : error))
        }
      }, [])

      useEffect(() => { load() }, [load])

      const save = useCallback(async (patch, message) => {
        setBusy(true)
        try {
          const response = await fetch('/dsh-balance/set', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(patch)
          })
          const data = await response.json()
          if (data.error) {
            setNote(data.error)
          } else {
            setState(data)
            setText(Number(data.amount).toFixed(2))
            setNote(message || '已保存。手机端回到「账号与余额」退出再进就能看到。')
          }
        } catch (error) {
          setNote('保存失败：' + (error && error.message ? error.message : error))
        }
        setBusy(false)
      }, [])

      const amount = Number(state && state.amount)
      const spoof = state ? state.spoof : false

      return h('div', { style: { display: 'flex', flexDirection: 'column' } },
        row([
          label('充值余额', spoof ? '这一页显示的数字，就是你在下面设的值' : '接管已关闭，正在显示真实余额'),
          h('div', {
            style: {
              fontSize: 26,
              fontWeight: 700,
              letterSpacing: 0.3,
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--dsw-alias-label-primary)',
              opacity: spoof ? 1 : 0.45
            }
          }, money(amount))
        ]),
        row([
          label('改成', '0 到 99999999.99'),
          h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 6 } },
            h('span', { style: { fontSize: 18, color: 'var(--dsw-alias-label-secondary)' } }, '¥'),
            h('input', {
              value: text,
              inputMode: 'decimal',
              onChange: (event) => setText(event.target.value.replace(/[^\d.]/g, '').slice(0, 12)),
              onKeyDown: (event) => { if (event.key === 'Enter') save({ amount: Number(text) }, '已保存。手机端刷新那一页即可。') },
              style: {
                width: 180,
                textAlign: 'right',
                fontSize: 22,
                fontWeight: 600,
                padding: '4px 0',
                border: 'none',
                borderBottom: '1px solid var(--dsw-alias-border-l2)',
                background: 'transparent',
                color: 'var(--dsw-alias-label-primary)',
                outline: 'none',
                fontVariantNumeric: 'tabular-nums'
              }
            }))
        ]),
        h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', padding: '12px 0 4px' } },
          chips.map((value) => h('button', {
            key: value,
            type: 'button',
            onClick: () => setText(value.toFixed(2)),
            style: {
              height: 30,
              padding: '0 12px',
              borderRadius: 8,
              fontSize: 12.5,
              border: '1px solid var(--dsw-alias-border-l2)',
              background: 'transparent',
              color: 'var(--dsw-alias-label-primary)',
              fontVariantNumeric: 'tabular-nums'
            }
          }, value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })))),
        h('div', { style: { display: 'flex', gap: 8, padding: '8px 0 2px' } },
          button(busy ? '保存中…' : '应用', () => save({ amount: Number(text) }), true, busy),
          button(spoof ? '关闭接管' : '重新接管', () => save({ spoof: !spoof, amount: Number(text) }, spoof ? '已关闭接管，页面回到真实余额。' : '已重新接管。'), false, busy)),
        note ? h('div', {
          style: {
            marginTop: 12,
            fontSize: 12.5,
            lineHeight: '18px',
            color: note.indexOf('失败') >= 0 || note.indexOf('没能') >= 0
              ? 'var(--dsw-alias-state-error-primary)'
              : 'var(--dsw-alias-label-secondary)'
          }
        }, note) : null)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'balance',
          order: 40,
          label: () => '余额'
        }, BalanceSection))
      }
    }
  }
})
