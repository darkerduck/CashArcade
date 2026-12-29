import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workshop } from '../heist/levels.js';
import {
    HZ, LIMIT, RADIUS, SPEED, UP, DOWN, LEFT, RIGHT, USE, direction,
    Session, Take, failureHint, onTile, seconds,
} from '../heist/engine.js';

const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8,
    'expected ' + expected + ', got ' + actual);
const frontOfGate = workshop.gate.x - workshop.gate.halfX - RADIUS;
function steps(take, count, input = 0) {
    for (let i = 0; i < count; i++) take.step(input);
}
function recordPlate() {
    const s = new Session();
    assert.equal(s.start(), true);
    s.advance(.9, 0);
    s.advance(1.1, UP);
    assert.equal(s.take.last('open').tick, 240);
    assert.equal(s.hold(), true);
    assert.equal(s.mode, 'ready');
    return s;
}

test('八秒共犯｜等待開始不計時，八方向等速，牆壁和地板邊界不能穿過', () => {
    const s = new Session();
    s.advance(9, RIGHT);
    assert.equal(s.take.tick, 0);
    const {x,z} = workshop.start;
    assert.equal(direction(0,0), 0);
    for (const dx of [-1,0,1]) for (const dz of [-1,0,1]) {
        if (!dx && !dz) continue;
        const take = new Take();
        steps(take, HZ/2, direction(dx,dz));
        const p = take.player;
        closeTo(Math.hypot(p.x-x, p.z-z), SPEED/2);
        assert.equal(Math.sign(p.x-x), dx);
        assert.equal(Math.sign(p.z-z), dz);
    }
    const room = new Take();
    steps(room, 160, UP);
    steps(room, 150, RIGHT);
    closeTo(room.player.x, workshop.walls[0].x - workshop.walls[0].halfX - RADIUS);
    steps(room, 480, DOWN | LEFT);
    closeTo(room.player.x, workshop.floor.left + RADIUS);
    closeTo(room.player.z, workshop.floor.front - RADIUS);
});
test('八秒共犯｜單人無法離開踏板再穿門，原地留守只補足餘下時間', () => {
    const a = new Take();
    steps(a, 132, UP);
    assert.ok(a.open);
    steps(a, 132, DOWN);
    steps(a, 350, RIGHT | USE);
    closeTo(a.player.x, frontOfGate);
    assert.equal(a.watch, false);
    assert.equal(a.last('close').tick, 133);
    const {saved} = recordPlate();
    assert.equal(saved.tick, LIMIT);
    assert.equal(saved.frames.length, 961);
    assert.ok(saved.tape.subarray(108,240).every(v => v === UP));
    assert.ok(saved.tape.subarray(240).every(v => v === 0));
    assert.equal(saved.last('hold').tick, 240);
    assert.ok(saved.open && onTile(saved.player, workshop.plate));
});
test('八秒共犯｜2.00 踩板，3.00 穿門，須由本體取錶後才能離場', () => {
    for (const use of [0,USE]) {
        const s = recordPlate();
        s.start();
        s.advance(.9, 0);
        s.advance(2.1, RIGHT);
        closeTo(s.frame.player.x, workshop.gate.x);
        assert.equal(seconds(s.frame.tick), '3.00');
        assert.equal(s.frame.open, true);
        assert.deepEqual(s.frame.copy, s.saved.frames[360].player);
        s.advance(1.7, RIGHT);
        s.advance(.1, use);
        s.advance(5, UP);
        assert.equal(s.mode, use ? 'won' : 'failed');
        assert.equal(s.take.last('open').tick, 240);
        assert.equal(s.take.last('cross').tick, 360);
        assert.equal(s.take.tick, use ? 714 : 960);
    }
});
test('八秒共犯｜2.50 離板，重現關門及受阻時間，行動超時不覆寫分身', () => {
    const s = new Session();
    s.start();
    steps(s,108);
    steps(s,132,UP);
    steps(s,59);
    steps(s,1,DOWN);
    assert.ok(s.hold());
    assert.equal(s.mode, 'recorded');
    assert.equal(s.saved, null);
    assert.ok(s.save());
    const original = s.saved;
    s.start();
    steps(s,131);
    steps(s,829,RIGHT);
    assert.equal(s.take.last('close').tick, 300);
    assert.equal(s.take.last('blocked').tick, 360);
    assert.match(failureHint(s.take), /2\.50 秒離開踏板，3\.00 秒抵達門口/);
    closeTo(s.take.player.x, frontOfGate);
    assert.equal(s.take.tick, 960);
    assert.equal(s.mode, 'failed');
    assert.equal(s.saved, original);
});
for (const stop of [360,288]) {
    test('八秒共犯｜開門延後 0.50 秒，忠實重演至 ' + seconds(stop) + ' 秒放手，沒有補走', () => {
        const tape = new Uint8Array(LIMIT).fill(RIGHT,0,stop);
        for (const open of [240,300]) {
            const t = new Take(tape);
            steps(t, open-132);
            steps(t, 132, UP);
            assert.equal(t.last('open').tick, open);
            closeTo(t.copy.x, frontOfGate);
            steps(t, LIMIT);
            assert.equal(t.tick, 960);
            assert.equal(t.last('timeout').tick, LIMIT);
            closeTo(t.copy.x, frontOfGate + Math.max(0,stop-open) * SPEED/HZ);
            assert.deepEqual(t.copy, t.frames[Math.max(stop,open)+1].copy);
        }
    });
}
test('八秒共犯｜窄門迎面交錯、分身停在門中央，都不影響本體的路線與速度', () => {
    // Keep the door powered throughout this isolated crossing.
    const level = {...workshop, start:{x:-.6,z:workshop.gate.z},
        plate:{...workshop.gate,halfX:4}};
    for (const crossing of [true,false]) {
        const alone = new Take(null, level);
        const pair = new Take(new Uint8Array(LIMIT).fill(crossing ? LEFT : 0,1),level);
        alone.step();
        pair.step();
        assert.ok(alone.open && pair.open);
        pair.copy.x = crossing ? 2.4 : workshop.gate.x;
        for (let t=1;t<=120;t++) {
            pair.step(RIGHT);
            alone.step(RIGHT);
            assert.deepEqual(pair.player, alone.player);
            if (t === 60) {
                closeTo(pair.player.x, workshop.gate.x);
                closeTo(pair.copy.x, pair.player.x);
            }
        }
        closeTo(pair.player.x, 2.4);
        closeTo(pair.player.distance, SPEED);
    }
});
test('八秒共犯｜踩板與離板的當步同時結算，關門不能把人送到另一側', () => {
    const tape = new Uint8Array(LIMIT).fill(UP,108,240);
    tape[260] = DOWN;
    const t = new Take(tape);
    steps(t, 240, RIGHT);
    assert.ok(t.open);
    closeTo(t.player.x, frontOfGate);
    t.step(RIGHT);
    closeTo(t.player.x, frontOfGate + SPEED/HZ);
    steps(t,20,RIGHT);
    assert.equal(t.open, false);
    assert.ok(t.player.x < workshop.gate.x);
    t.step(RIGHT);
    closeTo(t.player.x, frontOfGate);
    tape[260] = 0;
    tape[270] = DOWN;
    const through = new Take(tape);
    steps(through,272,RIGHT);
    assert.ok(!through.open && through.player.x > workshop.gate.x);
});
test('八秒共犯｜第 960 步抵達可成功，晚一步結束後不再讀取操作', () => {
    assert.equal(HZ, 120);
    assert.equal(LIMIT, 960);
    for (const delay of [354,355]) {
        const s = recordPlate();
        s.start();
        steps(s,delay);
        steps(s,456,RIGHT);
        steps(s,12,USE);
        steps(s,300,UP);
        assert.equal(s.mode, delay === 354 ? 'won' : 'failed');
        assert.equal(s.take.events.at(-1).type, delay === 354 ? 'exit' : 'timeout');
        assert.equal(s.take.tick, LIMIT);
        assert.equal(s.take.frames.length, LIMIT+1);
        assert.equal(s.take.frames[959].won, false);
    }
});
test('八秒共犯｜失敗後一鍵重試，連按無副作用，保留原分身與開門時間', () => {
    const s = recordPlate();
    const original = s.saved, tape = original.tape.slice();
    s.start();
    s.advance(12,0);
    assert.equal(s.mode,'failed');
    assert.ok(s.retry());
    const fresh = s.take;
    assert.equal(s.retry(),false);
    assert.equal(s.take, fresh);
    assert.equal(s.take.tick,0);
    assert.equal(s.mode,'ready');
    assert.equal(s.take.open,false);
    assert.equal(s.take.watch,false);
    assert.equal(s.take.player.x,workshop.start.x);
    assert.deepEqual(s.take.player, s.take.copy);
    s.advance(1,UP);
    assert.equal(s.take.tick,0);
    s.start();
    s.advance(2,RIGHT);
    assert.equal(s.take.last('open').tick,240);
    assert.equal(s.saved,original);
    assert.deepEqual(s.saved.tape,tape);
    assert.equal(s.hold(), false);
});
test('八秒共犯｜重錄前一人，取消、超時、再試均保留舊錄影，確認後才替換', () => {
    const s = recordPlate();
    const original = s.saved;
    const previous = s.lastRun;
    assert.ok(s.edit());
    assert.equal(s.take.copy,null);
    s.start();
    s.advance(8,RIGHT);
    assert.equal(s.saved,original);
    assert.equal(s.mode,'recorded');
    assert.ok(s.retry());
    assert.ok(s.editing);
    s.start();
    s.advance(1.2,UP);
    assert.ok(s.hold());
    assert.equal(s.saved,original);
    assert.ok(s.cancel());
    assert.equal(s.lastRun,previous);
    assert.equal(s.take.echo,original.tape);
    assert.ok(s.edit());
    s.start();
    s.advance(1.4,UP);
    s.hold();
    assert.ok(s.save());
    assert.notEqual(s.saved,original);
    assert.equal(s.saved.last('open').tick,132);
    assert.equal(s.editing,false);
    assert.equal(s.take.tick,0);
    assert.equal(s.save(),false);
});
test('八秒共犯｜清空全關可以復原，開始新錄影才放棄原本的分身和回放', () => {
    const s = recordPlate();
    const original = s.saved;
    s.start();
    s.advance(8,0);
    const failed = s.take;
    assert.ok(s.clear());
    assert.equal(s.saved,null);
    assert.equal(s.lastRun,null);
    assert.ok(s.undoClear());
    assert.equal(s.saved,original);
    assert.equal(s.lastRun,failed);
    assert.equal(s.take.tick,0);
    assert.equal(s.mode,'ready');
    assert.ok(s.clear());
    s.start();
    assert.equal(s.undoClear(),false);
    s.retry();
    assert.equal(s.undoClear(),false);
});
test('八秒共犯｜30、60、144 Hz 的按鍵時間與路徑一致，暫停期間不推進', () => {
    const paths = [30,60,144].map(fps=>{
        const s = recordPlate();
        s.start();
        for(let i=0;i<fps*3;i++) s.advance(1/fps,RIGHT);
        s.paused = true;
        s.advance(10,LEFT);
        assert.equal(s.take.tick,360);
        s.paused = false;
        for(let i=0;i<fps*5;i++) s.advance(1/fps,0);
        assert.equal(s.take.tick,LIMIT);
        return s.take;
    });
    assert.deepEqual(paths[1].frames,paths[0].frames);
    assert.deepEqual(paths[2].tape,paths[0].tape);
    assert.deepEqual(paths[2].frames,paths[0].frames);
});
test('八秒共犯｜回放可逐步定位開門、取錶與離場，不改寫現場或錄影', () => {
    const s = recordPlate();
    s.start();
    assert.equal(s.replay(),false);
    s.advance(3.9,RIGHT);
    s.step(USE);
    s.advance(2,UP);
    assert.equal(s.mode,'won');
    const last = s.frame, inputs = s.take.tape.slice();
    assert.ok(s.replay());
    assert.equal(s.retry(),false);
    assert.equal(s.edit(),false);
    s.seek(-99);
    assert.equal(s.frame.tick,0);
    s.seek(239);
    assert.equal(s.frame.open,false);
    s.seek(240);
    assert.equal(s.frame.open,true);
    s.seek(469);
    assert.ok(s.frame.watch);
    s.advance(10,LEFT);
    assert.equal(s.frame.tick,469);
    s.review.playing = true;
    s.advance(10,LEFT);
    assert.equal(s.review.playing,false);
    assert.equal(s.frame,last);
    assert.deepEqual(s.take.tape,inputs);
    assert.equal(s.mode,'won');
});
