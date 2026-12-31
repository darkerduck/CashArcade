(() => {
    'use strict';
    const actions = {
        a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
        s: 'brake', arrowdown: 'brake', ' ': 'nitro', shift: 'nitro'
    };
    function create({ buttons, pad, enabled, pause, retry, wake, root = document }) {
        const keyboard = new Map(), pointers = new Map();
        let stick = null;
        function held(action) {
            return [...keyboard.values()].includes(action) || [...pointers.values()].some(p => p.action === action);
        }
        function value() {
            const digital = Number(held('right')) - Number(held('left'));
            return { steer: digital || stick?.value || 0, brake: held('brake'), nitro: held('nitro') };
        }
        function sync() {
            for (const button of buttons) button.dataset.held = String(held(button.dataset.drive));
        }
        function clear() {
            const capture = [...pointers];
            keyboard.clear(); pointers.clear();
            if (stick && pad?.hasPointerCapture?.(stick.id)) pad.releasePointerCapture(stick.id);
            stick = null;
            for (const [id, { button }] of capture) {
                if (button.hasPointerCapture?.(id)) button.releasePointerCapture(id);
            }
            sync();
        }
        root.addEventListener('keydown', event => {
            if (event.altKey || event.ctrlKey || event.metaKey || root.querySelector?.('dialog[open]') ||
                event.target.closest?.('input, textarea, select, [contenteditable]')) return;
            const key = event.key.toLowerCase(), action = actions[key];
            if (key === ' ' && event.target.closest?.('button, a, summary')) return;
            if (action) {
                if (!enabled()) return;
                event.preventDefault();
                if (event.repeat) return;
                wake();
                keyboard.set(event.code || key, action);
                sync();
            } else if (['p', 'escape', 'r'].includes(key) && !event.repeat) {
                event.preventDefault();
                if (key === 'r') retry();
                else pause();
            }
        });
        root.addEventListener('keyup', event => {
            if (keyboard.delete(event.code || event.key.toLowerCase())) sync();
        });
        for (const button of buttons) {
            button.addEventListener('pointerdown', event => {
                if (!enabled() || event.button > 0 || pointers.has(event.pointerId)) return;
                event.preventDefault();
                pointers.set(event.pointerId, { action: button.dataset.drive, button });
                button.setPointerCapture?.(event.pointerId);
                wake(); sync();
            });
            for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
                button.addEventListener(event, e => { if (pointers.delete(e.pointerId)) sync(); });
            }
            button.addEventListener('contextmenu', event => event.preventDefault());
        }
        if (pad) {
            pad.addEventListener('pointerdown', e => {
                if (stick || !enabled() || e.button > 0) return;
                e.preventDefault();wake();
                stick = { id: e.pointerId, origin: e.clientX, width: Math.min(105, pad.clientWidth * .18), value: 0 };
                pad.setPointerCapture?.(e.pointerId);
            });
            pad.addEventListener('pointermove', e => {
                if (stick?.id !== e.pointerId) return;
                const dx=e.clientX-stick.origin;
                stick.value = Math.sign(dx) * Math.min(1,Math.max(0,(Math.abs(dx)-4)/stick.width));
            });
            for (const event of ['pointerup','pointercancel','lostpointercapture']) {
                pad.addEventListener(event, e => { if (stick?.id === e.pointerId) stick = null; });
            }
            pad.addEventListener('contextmenu', e=>e.preventDefault());
        }
        return { value, clear };
    }
    globalThis.AuroraInput = Object.freeze({ create });
})();
