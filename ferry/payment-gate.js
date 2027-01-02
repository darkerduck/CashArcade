/* CashLink owns pricing, checkout credentials and recovery of unfinished orders. */
(() => {
    'use strict';
    const publishableKey = 'clgame_71oOL8zb4zPuCUYIWFWFhsxgz3l6rngqJtngkYlkUGTA5Vyy';
    const sdk = 'https://linkincash.cc/arcade/sdk/v1.js';

    function checkout(value) {
        try {
            const url = new URL(value);
            if (url.origin === 'https://linkincash.cc' && !url.username && !url.password &&
                url.hash && !url.search && /^\/arcade\/checkout\/[a-f0-9-]+$/i.test(url.pathname)) return url.href;
        } catch { /* A malformed checkout must never become a link. */ }
        return '';
    }

    function create({ status, link }) {
        let arcade, connecting, cancelConnection, ready = false, busy = false, retryAt = 0;
        function report(error) {
            switch (error?.code) {
            case 'popup_blocked':
                if (error.checkoutUrl) {
                    const url = checkout(error.checkoutUrl);
                    link(url);
                    if (!url) return '無法核對付款連結。請允許 CashLink 彈出視窗後再試。';
                }
                return '付款視窗遭阻擋。請允許彈出視窗或手動開啟付款頁，再回來恢復原訂單。';
            case 'cancelled':
                return '已取消，尚未開攤。原訂單會保留，已付款請直接恢復。';
            case 'invalid_request': case 'invalid_credential': case 'idempotency_conflict':
                return '無法核對原訂單。請保留網站資料，使用 CashLink 恢復碼或回報問題。';
            case 'rate_limited': case 'temporarily_unavailable':
                retryAt = Date.now() + 1000 * (Number(error.retryAfter) > 0 ? Number(error.retryAfter) : 10);
                return '付款服務暫時忙碌，請稍後恢復原訂單。';
            case 'wrong_game':
                return 'CashLink 的網站或付款用途不符，已停止解鎖。';
            default:
                return '連線中斷或未能確認付款。請稍後恢復原訂單，勿重複付款。';
            }
        }
        function initialize() {
            if (ready) return Promise.resolve(true);
            if (connecting) return connecting;
            if (Date.now() < retryAt) return Promise.resolve(false);
            connecting = (async () => {
                try {
                    if (!window.CashLinkArcade) {
                        await new Promise((resolve, reject) => {
                            const script = document.createElement('script');
                            script.src = sdk;
                            script.referrerPolicy = 'no-referrer';
                            script.onload = resolve;
                            script.onerror = reject;
                            document.head.appendChild(script);
                        });
                    }
                    if (!arcade) {
                        arcade = window.CashLinkArcade.create({ publishableKey });
                        arcade.on('popup_blocked', e => { if (busy) link(checkout(e?.checkoutUrl)); });
                        arcade.on('cancelled', () => { if (busy) status('已取消付款，原訂單會保留。'); });
                        arcade.on('payment_status', order => {
                            if (!busy) return;
                            if (order?.payment_retrying) status('CashLink 正在重試原訂單，請勿再次付款。');
                            else if (order?.credit_status === 'available') status('已收到付款，請在 CashLink 頁面按「繼續遊戲」。');
                            else if (order?.payment_status === 'underpaid') status('付款尚未足額，請依原付款頁指示操作。');
                            else status('正在確認原訂單，請勿重複付款。');
                        });
                        arcade.on('unlocked', () => { if (busy) status('正在確認本次解鎖…'); });
                    }
                    const game = await arcade.handshake();
                    if (game?.origin !== 'https://darkerduck.github.io' || game.unlock_description !== '失敗後再來一局') {
                        throw { code: 'wrong_game' };
                    }
                    ready = true;
                    return true;
                } catch (error) {
                    status(report(error));
                    return false;
                }
            })().finally(() => { connecting = null; });
            return connecting;
        }
        async function unlock() {
            if (busy) return false;
            if (retryAt > Date.now()) {
                status('請等 ' + Math.ceil((retryAt - Date.now()) / 1000) + ' 秒再試。');
                return false;
            }
            if (!ready) {
                status('正在連線至 CashLink…');
                if (!window.CashLinkArcade && document.readyState !== 'complete') {
                    status('CashLink 尚在載入，請稍後再按「恢復付款」。');
                    return false;
                }
                const cancelled = new Promise(resolve => {
                    cancelConnection = () => {
                        status('已取消連線，尚未開攤。');
                        resolve(false);
                    };
                });
                if (await Promise.race([initialize(), cancelled])) status('連線完成，請再按一次以開啟付款頁。');
                cancelConnection = null;
                return false;
            }
            busy = true;
            link('');
            status('請在 CashLink 確認價格並完成付款，再按「繼續遊戲」。');
            try {
                // Preserve browser activation. Only the resolved promise can authorize a start.
                const order = await arcade.unlock();
                if (order?.credit_status !== 'consumed') throw new Error('Unconfirmed unlock');
                return true;
            } catch (error) {
                status(report(error));
                return false;
            } finally {
                busy = false;
            }
        }
        return { initialize, unlock, cancel() { if (busy) arcade.cancel(); else cancelConnection?.(); } };
    }
    globalThis.FerryPayment = Object.freeze({ create });
})();
