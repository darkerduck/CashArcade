import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
test('homepage exposes twenty-eight games and resolves local assets under the Pages subpath',()=>{
    const home=readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.equal([...home.matchAll(/class="game-card /g)].length,28);assert.match(home,/href="\.\/witness\/"/);assert.match(home,/href="\.\/glass\/"/);assert.match(home,/href="\.\/dragon\/"/);assert.match(home,/href="\.\/glyphshift\/"/);assert.match(home,/href="\.\/cuts\/"/);assert.match(home,/href="\.\/thunder\/"/);assert.match(home,/href="\.\/tidekeeper\/"/);assert.match(home,/href="\.\/express\/"/);assert.match(home,/href="\.\/heist\/"/);assert.match(home,/28 MACHINES ONLINE/);assert.match(home,/href="\.\/sixfold\/"/);assert.match(home,/href="\.\/ferry\/"/);assert.match(home,/href="\.\/afterglow\/"/);assert.match(home,/href="\.\/cogfront\/"/);assert.match(home,/href="\.\/arena\/"/);assert.match(home,/href="\.\/asteroids\/"/);assert.match(home,/href="\.\/bubbles\/"/);assert.match(home,/href="\.\/aurora\/"/);
    for(const page of ['index.html','arena/index.html','tests/arena-gallery.html','tests/arena-playtest.html','asteroids/index.html','tests/asteroids-gallery.html','bubbles/index.html','tests/bubbles-gallery.html','aurora/index.html','tests/aurora-gallery.html','cogfront/index.html','afterglow/index.html','ferry/index.html','sixfold/index.html','heist/index.html','express/index.html','tidekeeper/index.html','thunder/index.html','cuts/index.html','glyphshift/index.html','dragon/index.html','glass/index.html','witness/index.html']){
        const html=readFileSync(new URL('../'+page,import.meta.url),'utf8'),base=new URL(page,'https://example.test/CashArcade/');
        for(const [,value] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
            const url=new URL(value,base);if(url.origin!==base.origin)continue;assert.ok(url.pathname.startsWith('/CashArcade/'),url.href);
            const file=new URL('../'+url.pathname.slice('/CashArcade/'.length),import.meta.url);assert.ok(existsSync(fileURLToPath(file)),url.href);
        }
    }
});
