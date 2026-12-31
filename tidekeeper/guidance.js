// Read only the live simulation. Hints also follow pause, undo and retries.
export function guidance(game) {
    if(game.state==='ready')return '';
    const all=(kind,gate)=>game.agents.every(a=>a.kind!==kind || a.path[gate]);
    const held=game.agents.some(a=>game.held(a));
    const out=gate=>game.outlet(gate,'jelly');
    const leader=game.agents.find(a=>a.leader===a.id);
    const first=game.agents[0];
    switch(game.id+1){
    case 13:
        if(held)return '海馬還抓著海草。按「強流」切回緩流。';
        break;
    case 14:
        if(all('jelly','A') && held)return out('A')==='j'?'水母都過 A 了！轉 A，再換緩流放行海馬。':'海扇林的路接好了。換緩流讓海馬出發。';
        break;
    case 15:
        if(held && game.time>=2 && game.time<=4.7)return '海馬到 A 還要一點時間。現在切緩流，剛好能趕上換潮。';
        break;
    case 16:
    case 28:
        if(held && game.time>=1.6 && game.time<=2.4)return '現在切緩流！海馬游到紫色虛線時，海膽就會讓路。';
        break;
    case 18:
        if(leader.path.B==='f' && held)return out('B')==='h'?'海扇林的路接好了。換緩流放行海馬。':'領頭魚已過 B！讓 B 指向海扇林，換緩流放行海馬。';
        break;
    case 21:
        if(all('jelly','A') && !first.path.B && out('B')!=='j')return '水母都在兩閘之間了！現在轉一次金閘。';
        break;
    case 22:
        if(leader.path.A==='B' && !leader.path.B && out('B')!=='f')return '星星已過 A！轉一次金閘，讓幼龜逆游進 B。';
        break;
    case 23:
        if(all('jelly','B') && all('turtle','C') && held)return out('B')==='h'?'金閘已轉回，換緩流放行海馬。':'兩群都通過金閘了！轉回金閘，再切緩流。';
        break;
    case 24:
        if(all('turtle','A') && leader.path.A==='B' && out('C')!=='x')return '幼龜都過 A 了！現在轉 C，讓牠們逆游回家。';
        break;
    case 29:
        if(all('jelly','C') && all('turtle','B') && !leader.path.C && out('C')!=='f')return '兩群都過金閘了！現在轉回金閘，讓光魚進金羽礁。';
        break;
    case 30:
        if(all('turtle','C') && !all('jelly','A') && game.time>=6){
            if(out('B')!=='j')return '幼龜全過 C 了！把 B 轉向珊瑚，再開一次橙閘。';
            if(!game.returnAt)return '水母出發了！現在轉 A，讓水母游向 B。';
            return '水母的通道已接好，等牠們游過橙閘。';
        }
    }
    const {spring}=game.reef;
    if(spring && !game.returnAt && game.id<28){
        const edge=game.channels[first.edge];
        if(edge.to===spring.gate && edge.length-first.d<80){
            return '第一隻快到 '+spring.gate+' 了！現在轉橙閘，倒數結束會自動彈回。';
        }
    }
    return '';
}
