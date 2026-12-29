import { CHAIN_CAP, MAX_HP, MULTIPLIER } from './relay.js';

// The live pointer and the receipt share the same signed miss distance.
// Zero is dead center. The edges of the platform are at -1 and +1.
export function alignment(event) {
    const target=event.alternate && event.dock.bonus?event.dock.bonus:event.dock;
    const offset=event.error/target.width;
    return {
        offset:Math.max(-1.85,Math.min(1.85,offset)),
        center:target.perfect/target.width,
        label:event.blocked?'關閘':event.perfect?'正中':event.error<0?'偏早':'偏晚',
    };
}

export const guides=[
    ['甩掛',[
        '看金色車尾的虛線。落點變綠、中央顯示「現在甩」時，點鐵道、按甩掛鍵或敲空白鍵。',
        '指針在左邊表示偏早，右邊表示偏晚。進入綠區就能送達，對準中央亮帶可得正中。',
        '每甩一節，車尾就往前移，列車也會加速。自由路線不限時，錯過可等下一圈。',
        '送達得 60 分，正中得 100 分。每多連中一節多 10 分。結算時點貨件能單獨重練。',
    ]],
    ['月台',[
        '白色虛線是滑行結束時的月台位置，落點已計入海風。磁軌能把小幅偏差拉回來。',
        '易碎貨要落在粉色軟墊內。逆向行車時，指針仍是左早右晚。',
        '車頭進入亮藍軌道就會加速。甩出的貨車保留當時速度。',
        '紅叉表示現在甩出會撞閘。雙月台共用閘門，兩站都收急件，星號金站多 50 分。',
    ]],
    ['模式',[
        '自由路線達標、全數送達、全部正中可得一、二、三星。',
        '夜班合約須限時甩完、送達指定節數及所有 ◆ 急件。過關解鎖下一份，可分次補星。試跑不存成績。',
        '無盡接力每六站一圈。起始耐久 '+MAX_HP+' 格，失手或逾時每節扣 1 格，急件扣 2 格。連擊跨站，每節最多加 '+(CHAIN_CAP*10)+' 分。',
        '靠站選整備補 1 格，或快遞少 3 秒換得分 ×'+MULTIPLIER+'。可稍後續跑，下一班發車就會清除靠站點。',
    ]],
    ['操作',[
        'P 或 Esc 暫停與繼續，F 切換全螢幕。換路線會放棄正在行駛的班次。',
        '音符鍵開啟夜班電台。按左右箭頭切台，試聽不影響行車配樂。喇叭鍵另行控制音效。',
        '結算單上每一節都有落點刻度。點選貨件重練，再按「返回結算」看原成績。',
        '紀錄存在目前瀏覽器。所有模式都能免費重試。接力請等安全靠站後再關閉分頁。',
    ]],
];
