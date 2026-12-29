import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import levels from '../ferry/levels.js';
import score from '../ferry/score.js';

const { regions } = levels;

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');

test('machine 18 has a local image, three tags, a Pages game link and a working way back', () => {
    const home = read('index.html');
    const cards = [...home.matchAll(/<article class="game-card (\w+)-card">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, 18);
    const [, name, body] = cards[0];
    assert.equal(name, 'ferry');
    assert.match(body, /18 \/ NIGHT MARKET FERRY/);
    assert.match(body, /<h2>夜市別翻船<\/h2>/);
    assert.match(body, /src="\.\/assets\/covers\/ferry\.jpg\?v=\d+" alt="" width="1672" height="941"/);
    assert.equal([...body.matchAll(/<span>[^<]+<\/span>/g)].length, 3);
    assert.match(body, /全程免費/);
    const entry = body.match(/class="play-link" href="([^"]+)"/)[1];
    const back = read('ferry/index.html').match(/<a href="([^"]+)" class="brand" aria-label="返回 CashArcade 大廳">/)[1];
    for (const base of ['https://example.test/', 'https://example.test/CashArcade/']) {
        const destination = new URL(entry, base);
        assert.equal(destination.href, base + 'ferry/');
        assert.equal(new URL(back, destination).href, base);
    }
    for (const [, game, card] of cards) {
        assert.ok(card.includes('href="./' + game + '/"'));
        assert.ok(existsSync(new URL(game + '/index.html', root)));
    }
    assert.match(read('style.css'), /\.ferry-card \.play-link/);
});

test('ferry cover is the production-size JPEG and its prompt retains the wordless art direction', () => {
    const data = readFileSync(new URL('assets/covers/ferry.jpg', root));
    assert.equal(data.subarray(0, 3).toString('hex'), 'ffd8ff');
    assert.ok(data.length < 900 * 1024);
    let size;
    for (let offset = 2; offset < data.length - 9;) {
        assert.equal(data[offset], 0xff);
        const marker = data[offset + 1];
        if (marker === 0xc0 || marker === 0xc2) {
            size = [data.readUInt16BE(offset + 7), data.readUInt16BE(offset + 5)];
            break;
        }
        offset += 2 + data.readUInt16BE(offset + 2);
    }
    assert.deepEqual(size, [1672, 941]);
    const prompt = read('assets/covers/ferry-prompt.txt');
    for (const term of ['breakout.jpg', 'missile.jpg', 'flappy.jpg', 'No text', 'no letters', 'no numbers',
        'no title', 'no slogan', 'no logo', 'no watermark', 'no UI']) assert.ok(prompt.includes(term), term);
});

test('six distinct harbour scores repeat after 256 sixteenths and use the shared instruments', () => {
    const tunes = new Set();
    for (const [i, port] of regions.entries()) {
        const track = score.profile(i + 1);
        assert.ok(track.label.startsWith(port.short));
        assert.ok(track.bpm >= 90 && track.bpm <= 140);
        const phrase = Array.from({ length: 256 }, (_, n) => score.notesForStep(track, n));
        tunes.add(JSON.stringify(phrase.map(step => step.filter(note => note.voice === 'lead'))));
        for (const [n, step] of phrase.entries()) {
            assert.deepEqual(step, score.notesForStep(track, n + 256));
            for (const event of step) {
                assert.ok(['lead','echo','arp','bass','kick','snare','hat'].includes(event.voice));
                assert.ok(event.length > 0 && event.level > 0 && event.level <= 1);
                assert.ok(Number.isInteger(event.note) && event.note >= 0 && event.note <= 127);
            }
        }
        for (const voice of ['lead','echo','arp','bass','kick','snare','hat']) {
            assert.ok(phrase.flat().some(event => event.voice === voice));
        }
    }
    assert.equal(tunes.size, 6);
});

test('ferry sounds resolve to the shared synth and each port is covered in the guides', () => {
    const game = read('ferry/game.js'), audio = read('audio.js');
    for (const [, effect] of game.matchAll(/'(ferry[A-Z]\w+)'/g)) assert.ok(audio.includes(effect + ': { tones:'), effect);
    assert.match(game, /audioOutput: audio\.musicOutput/);
    assert.match(game, /musicMix: true/);
    assert.ok(read('README.md').includes('[夜市別翻船](ferry/)'));
    const guide = read('docs/PLAYER_GUIDE.md');
    for (const region of regions) {
        assert.ok(guide.includes(region.name));
        for (const dish of region.menu) assert.ok(guide.includes(dish.name));
    }
    const storage = read('docs/STORAGE_AND_PAYMENTS.md');
    for (const suffix of ['v1','sound-muted','music-muted','music-volume','motion']) {
        assert.ok(storage.includes('casharcade-ferry-' + suffix));
    }
    assert.ok(read('docs/TESTING_AND_DEPLOYMENT.md').includes('node --test tests/ferry*.test.mjs'));
});
