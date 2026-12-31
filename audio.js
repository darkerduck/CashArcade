(() => {
    'use strict';

    // Each voice is [start Hz, end Hz, duration seconds, delay seconds, level, wave, optional hold seconds].
    // Boost quiet effects by 18 dB while softly limiting loud or overlapping voices.
    const MASTER_LEVEL = .7;
    const VOICE_BOOST = 2.5;
    const OUTPUT_BOOST = 10 ** (18 / 20);
    const LIMIT_KNEE = .9;
    const LIMIT_HEADROOM = .09;
    const PANS = [0, -.22, .22, -.12, .12];
    const ROOM_SEND = .2;
    const EFFECTS = Object.freeze({
        // The Midnight Witness. Folder, pin, pencil, waking, doubt and seal.
        witnessOpen: { tones:[[213,98,.14,0,.022,'triangle']], noise:[.22,.043,1190] },
        witnessPin: { tones:[[740,504,.06,0,.046,'sine']], noise:[.046,.03,2070], minGap:45 },
        witnessPen: { tones:[[482,361,.045,0,.017,'sine']], noise:[.09,.055,2400], minGap:55 },
        witnessWake: { tones:[[642,642,.35,0,.044,'sine'],[971,971,.43,.071,.042,'sine'],[1448,1448,.55,.153,.027,'sine']],noise:[.22,.026,1930] },
        witnessDoubt: { tones:[[284,256,.19,0,.04,'triangle'],[247,197,.32,.12,.046,'triangle']] },
        witnessSolve: { tones:[[184,101,.18,0,.054,'triangle'],[554,554,.49,.06,.046,'sine'],[831,831,.55,.17,.041,'sine'],[1245,1245,.56,.28,.038,'sine']],noise:[.085,.042,612] },
        // Glassbreath. Air, flame, shears, minerals and annealing.
        glassBlow: { tones:[[144,203,.4,0,.011,'sine']], noise:[.46,.062,910], minGap:250 },
        glassFire: { tones:[[93,134,.22,0,.015,'triangle']], noise:[.34,.079,610], minGap:210 },
        glassJaw: { tones:[[861,632,.078,0,.046,'sine'],[1286,990,.078,.041,.018,'sine']], noise:[.05,.031,1470], minGap:80 },
        glassOre: { tones:[[1360,1360,.19,0,.042,'sine'],[1770,1770,.18,.058,.023,'sine']], minGap:90 },
        glassChime: { tones:[[697,697,.22,0,.051,'sine'],[1038,1038,.29,.09,.037,'sine']] },
        glassCool: { tones:[[682,273,.54,0,.022,'sine']], noise:[.48,.051,1385] },
        glassBreak: { tones:[[2053,1089,.11,0,.041,'triangle'],[1318,648,.16,.05,.038,'triangle'],[2260,1433,.24,.18,.032,'sine']], noise:[.23,.079,3800] },
        glassDone: { tones:[[587,587,.45,0,.053,'sine'],[740,740,.48,.12,.042,'sine'],[1109,1109,.6,.26,.035,'sine'],[1479,1479,.59,.45,.025,'sine']] },
        // Dragon's Share. Cards, split piles and treasure combinations.
        dragonPick: { tones: [[510,630,.048,0,.038,'sine']], noise: [.044,.025,3100], minGap: 50 },
        dragonLeft: { tones: [[540,665,.11,0,.052,'triangle']], noise: [.1,.028,1460] },
        dragonRight: { tones: [[800,950,.115,0,.044,'triangle']], noise: [.1,.027,1590] },
        dragonUndo: { tones: [[510,266,.13,0,.038,'sine']], noise: [.06,.021,2300] },
        dragonDeal: { tones: [[290,204,.064,0,.05,'triangle'],[300,222,.065,.115,.05,'triangle']], noise: [.215,.046,1780] },
        dragonClaim: { tones: [[880,1060,.15,0,.045,'triangle'],[1310,1590,.19,.071,.026,'sine']] },
        dragonCombo: { tones: [[740,740,.22,0,.04,'sine'],[1110,1110,.29,.07,.034,'sine'],[1480,1480,.45,.14,.035,'triangle']] },
        dragonWin: { tones: [[490,490,.24,0,.045,'triangle'],[735,735,.26,.1,.043,'triangle'],[1235,1235,.28,.18,.039,'sine'],[1470,1470,.49,.3,.036,'triangle']] },
        dragonLoss: { tones: [[385,365,.23,0,.048,'triangle'],[287,243,.38,.16,.04,'triangle']] },
        // Glyphshift. Paper, water and short brush gestures.
        glyphPick: { tones: [[540,680,.065,0,.026,'sine']], noise: [.064,.014,2450], minGap: 58 },
        glyphSwap: { tones: [[692,880,.15,0,.029,'triangle'],[1047,1320,.185,.075,.022,'sine']], noise: [.22,.019,3500] },
        glyphWave: { tones: [[245,104,.3,0,.022,'sine']], noise: [.55,.038,1150] },
        glyphUndo: { tones: [[664,349,.14,0,.027,'triangle']] },
        glyphMiss: { tones: [[201,175,.14,0,.033,'sine'],[174,145,.13,.078,.024,'triangle']], minGap: 100 },
        glyphFly: { tones: [[580,720,.24,.03,.017,'sine']], noise: [.32,.023,1700], minGap: 130 },
        glyphSeal: { tones: [[1174,1174,.4,0,.031,'sine'],[1760,1760,.46,.145,.018,'sine']], noise: [.125,.026,580] },
        glyphWin: { tones: [[523,523,.28,0,.04,'sine'],[659,659,.3,.11,.036,'sine'],[988,988,.46,.22,.026,'triangle']] },
        // Three Cuts. Short metal transients leave space for the city groove.
        cutSlice: { tones: [[1310,380,.08,0,.046,'triangle']], noise: [.134,.036,3800], minGap: 75 },
        cutUndo: { tones: [[536,303,.082,0,.036,'sine']] },
        cutBlast: { tones: [[140,42,.46,0,.065,'sine']], noise: [.58,.068,680], minGap: 230 },
        cutLand: { tones: [[94,37,.31,0,.05,'sine']], noise: [.32,.045,1270], minGap: 180 },
        cutDrive: { tones: [[91,165,.52,0,.038,'triangle'],[122,191,.48,.06,.027,'sine']] },
        cutCrack: { tones: [[394,84,.27,0,.052,'triangle']], noise: [.26,.05,2300], minGap: 95 },
        cutPass: { tones: [[586,586,.095,0,.038,'sine'],[879,879,.125,.082,.04,'sine']] },
        cutWin: { tones: [[440,440,.17,0,.041,'sine'],[659,659,.2,.12,.043,'sine'],[988,988,.35,.25,.042,'sine']] },
        cutFail: { tones: [[311,247,.16,0,.041,'triangle'],[222,132,.33,.14,.046,'sine']] },
        // Thunder Exposure: thunder rolls quietly below the camera and darkroom sounds.
        studioStorm: { tones: [[101, 44, .86, 0, .041, 'sine'], [89, 39, .77, .14, .038, 'sine']], noise: [.87, .036, 450], minGap: 950 },
        studioClick: { tones: [[1320, 434, .037, 0, .051, 'triangle'], [643, 288, .048, .066, .052, 'triangle']], noise: [.105, .049, 3210], minGap: 145 },
        studioFocus: { tones: [[716, 766, .08, 0, .036, 'sine'], [1012, 1012, .144, .076, .036, 'sine']], minGap: 110 },
        studioMiss: { tones: [[336, 194, .165, 0, .063, 'sine']], minGap: 125 },
        studioFilm: { tones: [[245, 352, .072, 0, .043, 'triangle'], [273, 442, .068, .075, .041, 'triangle']], noise: [.24, .027, 1250], minGap: 220 },
        studioPrint: { tones: [[523, 523, .237, 0, .042, 'sine'], [784, 784, .294, .139, .049, 'sine'], [1175, 1175, .38, .227, .044, 'sine']], minGap: 330 },
        studioBurn: { tones: [[531, 175, .376, 0, .043, 'triangle'], [257, 119, .454, .112, .048, 'sine']], noise: [.57, .027, 877], minGap: 350 },
        // Tidekeeper. Short bubble pairs for hand controls, longer glissandi for automatic changes.
        tideGate: { tones: [[306, 605, .073, 0, .073, 'sine'], [508, 831, .108, .041, .057, 'sine']], noise: [.068, .021, 1630], minGap: 60 },
        tidePair: { tones: [[351, 537, .104, 0, .069, 'triangle'], [580, 804, .112, .067, .054, 'sine'], [884, 1075, .108, .142, .045, 'sine']], minGap: 96 },
        tideFlow: { tones: [[196, 392, .24, 0, .059, 'sine'], [338, 691, .21, .072, .047, 'sine'], [629, 987, .17, .14, .035, 'sine']], noise: [.35, .031, 1350], minGap: 230 },
        tideSurge: { tones: [[123, 329, .21, 0, .076, 'triangle'], [267, 552, .19, .045, .046, 'sine']], noise: [.24, .035, 1840], minGap: 100 },
        tideEase: { tones: [[526, 292, .18, 0, .065, 'sine'], [324, 192, .2, .066, .044, 'sine']], noise: [.21, .019, 920], minGap: 100 },
        tideReverse: { tones: [[691, 335, .24, 0, .057, 'sine'], [335, 691, .3, .166, .058, 'sine']], noise: [.38, .024, 980], minGap: 390 },
        tideSpring: { tones: [[762, 344, .093, 0, .063, 'triangle'], [417, 641, .16, .081, .055, 'sine']], minGap: 130 },
        tideLeader: { tones: [[798, 896, .102, 0, .05, 'sine'], [1077, 1196, .147, .071, .043, 'sine']], minGap: 138 },
        tideShell: { tones: [[784, 784, .21, 0, .055, 'triangle'], [1175, 1175, .25, .092, .045, 'sine'], [1568, 1568, .33, .19, .039, 'sine']], minGap: 350 },
        tideHome: { tones: [[412, 658, .1, 0, .052, 'sine'], [986, 988, .198, .05, .047, 'sine']], minGap: 90 },
        tideUndo: { tones: [[852, 525, .09, 0, .061, 'sine'], [478, 292, .11, .051, .052, 'sine']], minGap: 80 },
        tideClock: { tones: [[812, 772, .092, 0, .048, 'triangle'], [812, 772, .092, .167, .041, 'sine']], minGap: 600 },
        tideSafe: { tones: [[494, 494, .218, 0, .061, 'triangle'], [740, 740, .222, .105, .063, 'sine'], [880, 880, .237, .181, .046, 'sine'], [1175, 1175, .405, .313, .054, 'sine']], minGap: 350 },
        tideLost: { tones: [[415, 280, .218, 0, .065, 'triangle'], [330, 154, .43, .132, .054, 'sine']], noise: [.27, .021, 900], minGap: 300 },
        // Midnight Express: the departure horn and coupler sit below the platform bells.
        expressHorn: { tones: [[275, 292, .34, 0, .077, 'triangle'], [412, 437, .34, .01, .049, 'sine'], [544, 580, .25, .02, .019, 'sine']], noise: [.19, .015, 1240], minGap: 150 },
        expressUncouple: { tones: [[975, 420, .039, 0, .062, 'triangle'], [308, 106, .123, .035, .10, 'triangle'], [750, 392, .051, .097, .042, 'sine']], noise: [.19, .049, 2250], minGap: 120 },
        expressDock: { tones: [[331, 147, .09, 0, .082, 'triangle'], [855, 830, .26, .042, .062, 'sine']], noise: [.066, .022, 1700], minGap: 120 },
        expressCenter: { tones: [[659, 659, .147, 0, .059, 'triangle'], [988, 988, .23, .066, .065, 'sine'], [1976, 1976, .21, .07, .019, 'sine']], minGap: 120 },
        expressGold: { tones: [[740, 740, .145, 0, .055, 'sine'], [1109, 1109, .20, .064, .064, 'triangle'], [1480, 1480, .32, .124, .051, 'sine']], minGap: 120 },
        expressGate: { tones: [[469, 112, .068, 0, .080, 'triangle'], [257, 69, .138, .044, .103, 'triangle'], [147, 93, .139, .147, .076, 'sine']], noise: [.195, .057, 1260], minGap: 160 },
        expressGlass: { tones: [[1850, 1520, .064, 0, .035, 'triangle'], [2337, 1720, .12, .046, .026, 'sine'], [1238, 645, .13, .077, .042, 'triangle']], noise: [.21, .041, 4150], minGap: 150 },
        expressMiss: { tones: [[408, 143, .21, 0, .077, 'triangle'], [258, 96, .13, .083, .039, 'sine']], noise: [.14, .034, 1140], minGap: 140 },
        expressWarning: { tones: [[914, 886, .09, 0, .051, 'sine'], [914, 886, .09, .13, .041, 'sine']], minGap: 600 },
        expressRepair: { tones: [[192, 92, .075, 0, .086, 'triangle'], [230, 133, .076, .078, .074, 'triangle'], [686, 864, .125, .15, .041, 'sine']], noise: [.082, .034, 1670], minGap: 180 },
        expressRush: { tones: [[170, 485, .207, 0, .073, 'triangle'], [326, 816, .179, .063, .041, 'sine']], noise: [.17, .028, 1720], minGap: 210 },
        expressArrival: { tones: [[554, 554, .182, 0, .070, 'sine'], [830, 830, .21, .146, .070, 'triangle'], [1109, 1109, .37, .29, .052, 'sine']], minGap: 220 },
        expressBrake: { tones: [[251, 104, .34, 0, .085, 'triangle'], [542, 171, .28, .12, .032, 'sine']], noise: [.38, .049, 2180], minGap: 220 },
        heistUnlock: { tones: [[1840, 670, .032, 0, .021, 'sine'], [190, 87, .096, .034, .078, 'triangle'], [660, 1100, .129, .078, .032, 'sine']], noise: [.084, .024, 2170], minGap: 65 },
        heistLock: { tones: [[334, 122, .07, 0, .052, 'triangle'], [167, 71, .13, .055, .085, 'sine']], noise: [.084, .04, 1390], minGap: 80 },
        heistBell: { tones: [[892, 880, .41, 0, .047, 'sine'], [1767, 1760, .26, .007, .02, 'sine'], [2485, 2460, .14, .011, .009, 'sine']], minGap: 95 },
        heistSeen: { tones: [[420, 880, .12, 0, .041, 'triangle']], minGap: 320 },
        heistAlarm: { tones: [[486, 882, .16, 0, .051, 'triangle'], [490, 888, .16, .18, .05, 'triangle'], [183, 87, .33, .32, .068, 'sine']], noise: [.085, .031, 1120], minGap: 350 },
        heistHandoff: { tones: [[523, 523, .126, 0, .047, 'sine'], [784, 784, .19, .087, .046, 'sine']], minGap: 58 },
        heistErase: { tones: [[1470, 148, .29, 0, .034, 'sine'], [735, 74, .32, .03, .035, 'sine']], noise: [.24, .019, 3400], minGap: 120 },
        heistDelay: { tones: [[640, 582, .052, 0, .044, 'triangle'], [640, 582, .05, .101, .027, 'triangle']], minGap: 190 },
        ferryHorn: { tones: [[155, 149, .76, 0, .038, 'sawtooth'], [232, 224, .7, .04, .034, 'triangle']], noise: [.4, .009, 680], minGap: 1200 },
        ferryCook: { tones: [[315, 760, .072, 0, .046, 'sine'], [384, 806, .085, .08, .036, 'sine']], noise: [.21, .022, 3800], minGap: 90 },
        ferryReady: { tones: [[880, 880, .18, 0, .043, 'triangle'], [1320, 1318, .31, .095, .032, 'sine']], minGap: 110 },
        ferryFlip: { tones: [[615, 890, .09, 0, .052, 'triangle'], [925, 1250, .1, .12, .052, 'triangle']], minGap: 160 },
        ferryTurn: { tones: [[416, 1320, .12, 0, .032, 'sine'], [1060, 510, .09, .19, .035, 'sine']], noise: [.3, .035, 5100] },
        ferryIce: { tones: [[1475, 1430, .06, 0, .025, 'sine'], [1890, 1830, .085, .055, .025, 'sine']], noise: [.115, .018, 6000], minGap: 100 },
        ferryServe: { tones: [[735, 738, .13, 0, .05, 'sine'], [1105, 1108, .21, .06, .042, 'triangle'], [1472, 1475, .3, .13, .023, 'sine']] },
        ferryLate: { tones: [[440, 358, .108, 0, .043, 'triangle'], [364, 218, .2, .115, .048, 'triangle']], minGap: 750 },
        ferryLift: { tones: [[185, 375, .12, 0, .065, 'triangle']], noise: [.065, .03, 1850], minGap: 100 },
        ferryDrop: { tones: [[205, 76, .17, 0, .09, 'sine'], [1170, 940, .05, .03, .016, 'sine']], noise: [.12, .041, 1260], minGap: 110 },
        ferryLeak: { tones: [[326, 248, .19, 0, .063, 'triangle'], [326, 226, .24, .25, .065, 'triangle']], noise: [.42, .05, 1450], minGap: 900 },
        ferryPump: { tones: [[223, 104, .1, 0, .058, 'triangle'], [126, 289, .16, .14, .047, 'sine']], noise: [.28, .039, 1250], minGap: 320 },
        ferryWatch: { tones: [[598, 600, .18, 0, .046, 'sine'], [450, 450, .26, .19, .044, 'triangle']], minGap: 500 },
        ferryFlare: { tones: [[219, 1320, .36, 0, .027, 'sine'], [156, 47, .33, .36, .084, 'sine']], noise: [.68, .025, 3600], minGap: 800 },
        cogSlash: { tones: [[900, 300, .09, 0, .03, 'sawtooth']], noise: [.07, .03, 5200], minGap: 70 },
        cogSlashHeavy: { tones: [[620, 120, .2, 0, .05, 'sawtooth'], [160, 60, .22, .02, .05, 'triangle']], noise: [.16, .05, 3200], minGap: 120 },
        cogBurst: { tones: [[220, 60, .45, 0, .06, 'triangle']], noise: [.5, .07, 1800], minGap: 300 },
        cogCharge: { tones: [[140, 520, .22, 0, .05, 'square'], [260, 900, .18, .04, .03, 'triangle']], noise: [.2, .04, 2600], minGap: 300 },
        cogDodge: { tones: [[300, 180, .12, 0, .025, 'triangle']], noise: [.1, .025, 2400], minGap: 150 },
        cogDeploy: { tones: [[392, 523, .1, 0, .035, 'square'], [523, 659, .12, .09, .03, 'triangle']], noise: [.18, .02, 3000], minGap: 90 },
        cogKill: { tones: [[520, 180, .14, 0, .03, 'square'], [1400, 900, .06, .03, .015, 'triangle']], noise: [.1, .03, 4200], minGap: 60 },
        cogHurt: { tones: [[200, 80, .25, 0, .06, 'sawtooth']], noise: [.18, .04, 1200], minGap: 180 },
        cogTrain: { tones: [[140, 90, .2, 0, .04, 'square']], noise: [.12, .03, 900], minGap: 260 },
        cogBlast: { tones: [[150, 40, .45, 0, .065, 'triangle']], noise: [.42, .07, 1300], minGap: 90 },
        cogShot: { tones: [[1200, 400, .06, 0, .018, 'square']], noise: [.05, .025, 5000], minGap: 70 },
        cogHeal: { tones: [[660, 990, .14, 0, .025, 'sine'], [990, 1320, .12, .08, .02, 'sine']], minGap: 250 },
        cogOverdrive: { tones: [[110, 440, .5, 0, .06, 'sawtooth', .1], [220, 880, .45, .08, .04, 'square']], noise: [.4, .04, 2200] },
        cogBoss: { tones: [[82, 110, .6, 0, .07, 'sawtooth', .2], [110, 82, .6, .5, .07, 'sawtooth', .2]], minGap: 1500 },
        cogBossAttack: { tones: [[180, 50, .5, 0, .07, 'triangle']], noise: [.45, .07, 900], minGap: 200 },
        cogDenied: { tones: [[220, 180, .08, 0, .025, 'square']], minGap: 200 },
        cogWin: { tones: [[392, 392, .14, 0, .045, 'square'], [523, 523, .14, .14, .045, 'square'], [659, 659, .14, .28, .045, 'square'], [784, 784, .4, .42, .05, 'triangle']] },
        cogLose: { tones: [[330, 247, .25, 0, .045, 'triangle'], [247, 165, .4, .22, .045, 'triangle']] },
        auroraStart: { tones: [[330, 440, .16, 0, .031, 'square'], [550, 660, .22, .15, .044, 'triangle']] },
        auroraBoost: { tones: [[128, 710, .36, 0, .052, 'sawtooth'], [210, 1020, .38, .05, .036, 'triangle']], noise: [.25, .023, 2500], minGap: 240 },
        auroraPass: { tones: [[420, 805, .12, 0, .026, 'triangle'], [720, 1050, .09, .045, .018, 'square']], minGap: 120 },
        auroraCell: { tones: [[540, 720, .11, 0, .035, 'square'], [720, 1060, .15, .11, .043, 'triangle']] },
        auroraCrash: { tones: [[165, 37, .34, 0, .063, 'sawtooth']], noise: [.29, .044, 910], minGap: 300 },
        auroraBrake: { tones: [[350, 119, .29, 0, .023, 'triangle']], noise: [.24, .028, 2200], minGap: 260 },
        auroraTunnel: { tones: [[170, 305, .26, 0, .026, 'triangle'], [310, 495, .25, .11, .025, 'sine']] },
        auroraWin: { tones: [[523, 523, .13, 0, .04, 'square'], [659, 659, .14, .12, .035, 'triangle'], [880, 880, .34, .24, .036, 'triangle']] },
        auroraLost: { tones: [[367, 220, .22, 0, .035, 'triangle'], [196, 92, .33, .19, .037, 'triangle']] },
        bubbleLaunch: { tones: [[290, 620, .11, 0, .03, 'triangle']], minGap: 70 },
        bubbleBounce: { tones: [[895, 730, .085, 0, .021, 'sine']], minGap: 65 },
        bubbleAttach: { tones: [[520, 345, .080, 0, .02, 'triangle']], minGap: 75 },
        bubblePop: { tones: [[725, 1050, .11, 0, .045, 'triangle'], [980, 1410, .12, .05, .032, 'sine']], minGap: 100 },
        bubbleDrop: { tones: [[990, 760, .15, 0, .04, 'square'], [750, 565, .18, .07, .038, 'triangle'], [530, 320, .25, .15, .027, 'sine']], minGap: 125 },
        bubblePulse: { tones: [[235, 42, .30, 0, .051, 'triangle']], noise: [.19, .019, 1600] },
        bubbleDrill: { tones: [[350, 1030, .16, 0, .035, 'sawtooth'], [850, 490, .23, .08, .025, 'triangle']] },
        bubbleCrack: { tones: [[1120, 610, .13, 0, .025, 'square']], noise: [.085, .014, 2350] },
        bubbleDescend: { tones: [[300, 130, .26, 0, .038, 'triangle'], [245, 100, .2, .09, .031, 'square']] },
        bubbleWin: { tones: [[523, 523, .12, 0, .039, 'square'], [659, 659, .12, .09, .038, 'triangle'], [784, 784, .14, .19, .042, 'square'], [1047, 1047, .26, .28, .033, 'triangle']] },
        bubbleLost: { tones: [[390, 262, .19, 0, .039, 'triangle'], [262, 165, .27, .12, .034, 'triangle']] },
        starPulse: { tones: [[645, 285, .085, 0, .026, 'square']], minGap: 115 },
        starSpread: { tones: [[780, 290, .12, 0, .030, 'sawtooth']], minGap: 150 },
        starLaser: { tones: [[1280, 480, .16, 0, .034, 'triangle'], [820, 380, .09, .025, .016, 'square']], minGap: 200 },
        starRock: { tones: [[230, 73, .17, 0, .035, 'triangle']], noise: [.13, .028, 1700], minGap: 60 },
        starBurst: { tones: [[160, 54, .26, 0, .055, 'triangle']], noise: [.20, .040, 1100], minGap: 85 },
        starPickup: { tones: [[460, 690, .12, 0, .045, 'square'], [690, 1035, .16, .11, .043, 'triangle']] },
        starShield: { tones: [[370, 1050, .19, 0, .052, 'sine'], [780, 470, .12, .08, .024, 'triangle']] },
        starHurt: { tones: [[180, 63, .29, 0, .062, 'sawtooth']], noise: [.18, .025, 1050], minGap: 145 },
        starHole: { tones: [[570, 33, .64, 0, .058, 'triangle'], [138, 37, .52, .06, .026, 'square']], noise: [.48, .034, 850] },
        starBoss: { tones: [[103, 138, .31, 0, .042, 'square'], [138, 96, .37, .24, .042, 'triangle']], minGap: 1000 },
        starBossDown: { tones: [[160, 31, .76, 0, .058, 'triangle'], [398, 797, .31, .34, .032, 'square']], noise: [.47, .047, 890] },
        starClear: { tones: [[523, 523, .14, 0, .044, 'square'], [659, 659, .14, .13, .040, 'square'], [784, 784, .27, .26, .038, 'triangle']] },
        arenaArc: { tones: [[580, 210, .10, 0, .025, 'square']], minGap: 180 },
        arenaChain: { tones: [[920, 470, .075, 0, .023, 'triangle'], [660, 320, .07, .04, .018, 'square']], minGap: 200 },
        arenaDash: { tones: [[180, 720, .18, 0, .055, 'triangle']], noise: [.14, .025, 2000], minGap: 150 },
        arenaExplosion: { tones: [[125, 38, .28, 0, .055, 'triangle']], noise: [.22, .04, 1400], minGap: 75 },
        arenaShield: { tones: [[310, 930, .2, 0, .06, 'sine'], [930, 620, .15, .12, .025, 'triangle']], minGap: 120 },
        arenaHurt: { tones: [[160, 45, .3, 0, .07, 'sawtooth']], noise: [.22, .035, 800], minGap: 150 },
        arenaUpgrade: { tones: [[440, 660, .12, 0, .05, 'square'], [660, 990, .18, .12, .05, 'triangle']] },
        arenaBoss: { tones: [[110, 165, .24, 0, .04, 'square'], [165, 110, .24, .24, .04, 'triangle']], minGap: 1500 },
        arenaBossDown: { tones: [[150, 36, .7, 0, .075, 'triangle'], [440, 880, .32, .35, .04, 'square']], noise: [.6, .055, 1000], minGap: 450 },
        snakeShield: { tones: [[260, 660, .3, 0, .1, 'triangle', .07]] },
        snakeSlow: { tones: [[480, 150, .42, 0, .10, 'triangle', .06]] },
        snakeShrink: { tones: [[650, 250, .24, 0, .10, 'triangle'], [420, 160, .2, .12, .08, 'sine']] },
        snakeMagnet: { tones: [[180, 380, .22, 0, .10, 'triangle'], [380, 760, .22, .18, .085, 'triangle']] },
        snakeEmp: { tones: [[180, 55, .38, 0, .11, 'triangle', .08]], noise: [.25, .07, 2100] },
        snakePortal: { tones: [[180, 880, .25, 0, .09, 'triangle'], [660, 220, .2, .12, .07, 'sine']], minGap: 120 },
        snakeShieldHit: { tones: [[780, 270, .24, 0, .09, 'triangle']], noise: [.12, .035, 2200], minGap: 100 },
        snakeWarning: { tones: [[360, 460, .14, 0, .045, 'triangle']], minGap: 450 },
        assaultStart: { tones: [[220, 440, .12, 0, .07, 'triangle'], [440, 880, .2, .12, .07, 'square']] },
        assaultShot: { tones: [[840, 290, .07, 0, .027, 'square']], minGap: 130 },
        assaultLaser: { tones: [[360, 180, .10, 0, .035, 'sawtooth']], minGap: 170 },
        assaultExplosion: { tones: [[130, 40, .22, 0, .06, 'triangle']], noise: [.18, .04, 1500], minGap: 70 },
        assaultHurt: { tones: [[170, 50, .3, 0, .08, 'sawtooth']], noise: [.24, .045, 850], minGap: 150 },
        assaultPickup: { tones: [[523, 784, .10, 0, .065, 'square'], [784, 1047, .13, .10, .065, 'triangle']] },
        assaultBomb: { tones: [[95, 38, .6, 0, .09, 'triangle'], [220, 880, .28, .06, .04, 'square']], noise: [.5, .06, 1100], minGap: 450 },
        assaultPart: { tones: [[190, 60, .36, 0, .07, 'triangle']], noise: [.28, .05, 1900], minGap: 110 },
        assaultBossDown: { tones: [[145, 36, .7, 0, .08, 'triangle'], [523, 1047, .3, .35, .05, 'square']], noise: [.65, .06, 1100], minGap: 450 },
        defenseStart: { tones: [[220, 440, .22, 0, .12, 'triangle', .06]] },
        defenseLaunch: { tones: [[300, 760, .17, 0, .11, 'triangle', .045]], noise: [.08, .04, 2300] },
        defenseBlast: { tones: [[170, 60, .34, 0, .1, 'triangle', .08]], noise: [.28, .08, 1700], minGap: 65 },
        defenseChain: { tones: [[380, 190, .19, 0, .085, 'triangle', .04]], noise: [.12, .055, 2400], minGap: 80 },
        defenseArmor: { tones: [[660, 280, .16, 0, .07, 'triangle', .03]], minGap: 65 },
        defenseDamage: { tones: [[180, 55, .45, 0, .12, 'triangle', .10]], noise: [.35, .075, 950], minGap: 100 },
        defensePickup: { tones: [[523, 784, .18, 0, .1, 'triangle', .06], [784, 1047, .20, .15, .1, 'triangle', .05]] },
        defenseShield: { tones: [[300, 650, .25, 0, .11, 'sine', .08]], minGap: 80 },
        defenseAlarm: { tones: [[440, 660, .30, 0, .1, 'triangle', .12], [440, 660, .30, .35, .1, 'triangle', .12]] },
        defenseBoss: { tones: [[220, 45, .7, 0, .12, 'triangle', .2]], noise: [.65, .09, 1900] },
        defenseUpgrade: { tones: [[523, 659, .16, 0, .1, 'triangle', .04], [784, 1047, .24, .17, .11, 'triangle', .06]] },
        confirm: { tones: [[660, 880, .09, 0, .10, 'sine']] },
        start: { tones: [[392, 523, .10, 0, .11, 'triangle'], [523, 784, .12, .10, .09, 'triangle']] },
        food: { tones: [[520, 260, .24, 0, .12, 'triangle', .09], [260, 180, .19, 0, .07, 'sine', .055]], noise: [.035, .035, 1800] },
        dessert: { tones: [[784, 1047, .10, 0, .09, 'triangle'], [1047, 1319, .11, .09, .10, 'sine']] },
        bomb: { tones: [[220, 65, .28, 0, .12, 'sawtooth']], noise: [.22, .07, 800] },
        speed: { tones: [[523, 523, .08, 0, .08, 'triangle'], [659, 659, .08, .09, .08, 'triangle'], [784, 988, .13, .18, .09, 'triangle']] },
        wrap: { tones: [[330, 220, .085, 0, .055, 'sine']], minGap: 90 },
        pause: { tones: [[440, 330, .10, 0, .07, 'triangle']] },
        resume: { tones: [[440, 660, .10, 0, .08, 'triangle']] },
        lose: { tones: [[440, 330, .15, 0, .10, 'triangle'], [330, 220, .20, .15, .09, 'triangle']] },
        win: { tones: [[523, 523, .11, 0, .10, 'triangle'], [659, 659, .11, .12, .10, 'triangle'], [784, 784, .11, .24, .10, 'triangle'], [1047, 1047, .24, .36, .11, 'triangle']] },
        wall: { tones: [[240, 190, .065, 0, .045, 'sine']], minGap: 75 },
        paddle: { tones: [[330, 510, .075, 0, .075, 'triangle']], minGap: 85 },
        brick: { tones: [[660, 480, .09, 0, .075, 'triangle']], minGap: 45 },
        crack: { tones: [[420, 230, .11, 0, .075, 'sawtooth']], noise: [.055, .045, 1800], minGap: 45 },
        reinforced: { tones: [[740, 520, .13, 0, .09, 'triangle'], [520, 780, .08, .07, .06, 'sine']], noise: [.045, .035, 2600], minGap: 45 },
        life: { tones: [[320, 180, .20, 0, .09, 'triangle']], noise: [.11, .045, 900] },
        level: { tones: [[523, 523, .10, 0, .09, 'triangle'], [784, 784, .10, .12, .09, 'triangle'], [1047, 1047, .18, .24, .10, 'triangle']] },
        flap: { tones: [[390, 570, .105, 0, .065, 'sine']], minGap: 55 },
        pass: { tones: [[740, 990, .11, 0, .085, 'sine']], minGap: 80 },
        breakoutCharge: { tones: [[135, 280, .32, 0, .08, 'triangle', .10]], minGap: 200 },
        breakoutImpulse: { tones: [[170, 360, .20, 0, .09, 'triangle', .07]], noise: [.09, .035, 1200], minGap: 120 },
        breakoutStrong: { tones: [[150, 470, .26, 0, .12, 'triangle', .08], [310, 180, .22, .02, .07, 'sine']], noise: [.13, .05, 1600], minGap: 100 },
        breakoutHeavy: { tones: [[145, 65, .24, 0, .11, 'triangle', .065]], noise: [.13, .055, 1000], minGap: 65 },
        breakoutTiny: { tones: [[650, 440, .16, 0, .065, 'triangle', .04]], minGap: 70 },
        breakoutPower: { tones: [[330, 660, .16, 0, .11, 'triangle', .05], [660, 880, .20, .12, .10, 'triangle', .05]] },
        breakoutPortal: { tones: [[180, 980, .29, 0, .09, 'triangle', .04], [700, 260, .20, .08, .055, 'sine']], minGap: 110 },
        breakoutMagnetic: { tones: [[110, 190, .22, 0, .08, 'sawtooth', .04]], minGap: 160 },
        breakoutSwitch: { tones: [[160, 250, .18, 0, .10, 'square'], [330, 660, .18, .16, .09, 'triangle']], noise: [.12, .04, 1200] },
        breakoutExplosion: { tones: [[170, 45, .32, 0, .12, 'triangle', .06]], noise: [.24, .085, 1100], minGap: 80 },
        breakoutLightning: { tones: [[240, 100, .17, 0, .08, 'sawtooth']], noise: [.14, .065, 2600], minGap: 100 },
        breakoutLaser: { tones: [[390, 180, .13, 0, .065, 'triangle']], minGap: 160 },
        breakoutBoss: { tones: [[120, 220, .22, 0, .11, 'sawtooth', .08], [220, 120, .22, .23, .10, 'sawtooth', .08]] },
        breakoutBossDown: { tones: [[190, 50, .45, 0, .13, 'triangle', .09], [440, 880, .22, .32, .09, 'triangle']], noise: [.40, .09, 1300], minGap: 250 },
    });

    function limiterCurve() {
        const curve = new Float32Array(4097);
        for (let index = 0; index < curve.length; index += 1) {
            const input = index * 2 / (curve.length - 1) - 1;
            const boosted = Math.abs(input) * OUTPUT_BOOST;
            const limited = boosted <= LIMIT_KNEE
                ? boosted
                : LIMIT_KNEE + LIMIT_HEADROOM * (1 - Math.exp(-(boosted - LIMIT_KNEE) / LIMIT_HEADROOM));
            curve[index] = Math.sign(input) * limited;
        }
        return curve;
    }

    function create({ storageKey, toggleButton, outputLevel = 1, musicMix = false }) {
        let muted = false;
        let context;
        let output;
        let mix;
        let input;
        let unavailable = false;
        const lastPlayed = new Map();
        let voiceEnds = [];

        try { muted = localStorage.getItem(storageKey) === '1'; } catch { /* Current page still has a sound setting. */ }

        function updateButton() {
            const label = muted ? '開啟音效' : '關閉音效';
            toggleButton.setAttribute('aria-label', label);
            toggleButton.setAttribute('title', label);
            toggleButton.setAttribute('aria-pressed', String(!muted));
        }

        function getContext() {
            if (unavailable) return null;
            if (context) return context;
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) { unavailable = true; return null; }
            try {
                context = new AudioContextClass();
                // Opt-in final mix bus: preserve the existing SFX gain and limit only
                // loud music+SFX sums. Unchanged games keep their original graph.
                let destination = context.destination;
                if (musicMix && typeof context.createWaveShaper === 'function') {
                    mix = context.createGain();
                    const safety = context.createWaveShaper(), curve = new Float32Array(4097);
                    for (let i = 0; i < curve.length; i++) {
                        const x = i * 2 / (curve.length - 1) - 1, a = Math.abs(x);
                        curve[i] = Math.sign(x) * (a <= .88 ? a : .88 + .1 * (1 - Math.exp(-(a - .88) / .1)));
                    }
                    safety.curve = curve; safety.oversample = '4x';
                    mix.connect(safety); safety.connect(context.destination); destination = mix;
                }
                output = context.createGain();
                output.gain.value = MASTER_LEVEL;
                input = output;
                if (typeof context.createConvolver === 'function') {
                    // A short room gives every effect a tail without touching dry levels.
                    try {
                        const room = context.createConvolver(), length = Math.ceil(context.sampleRate * .55);
                        const impulse = context.createBuffer(2, length, context.sampleRate);
                        for (let channel = 0; channel < 2; channel += 1) {
                            const data = impulse.getChannelData(channel);
                            for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3;
                        }
                        room.buffer = impulse;
                        const send = context.createGain();
                        input = context.createGain();
                        send.gain.value = ROOM_SEND;
                        input.connect(output); input.connect(send); send.connect(room); room.connect(output);
                    } catch { input = output; }
                }
                if (typeof context.createWaveShaper === 'function') {
                    const limiter = context.createWaveShaper();
                    limiter.curve = limiterCurve();
                    limiter.oversample = '4x';
                    output.connect(limiter);
                    if (outputLevel !== 1) {
                        const headroom = context.createGain();
                        headroom.gain.value = Number.isFinite(outputLevel) ? Math.max(0, Math.min(1, outputLevel)) : 1;
                        limiter.connect(headroom);
                        headroom.connect(destination);
                    } else limiter.connect(destination);
                } else {
                    output.connect(destination);
                }
                return context;
            } catch {
                unavailable = true;
                return null;
            }
        }

        function resume() {
            if (muted) return;
            const audio = getContext();
            if (audio && audio.state === 'suspended') {
                try { Promise.resolve(audio.resume()).catch(() => {}); } catch { /* Sound is optional. */ }
            }
        }

        function envelope(gain, start, duration, level, hold = 0) {
            gain.setValueAtTime(.0001, start);
            const attackEnd = start + Math.min(.008, duration / 3);
            const peak = level * VOICE_BOOST;
            gain.exponentialRampToValueAtTime(peak, attackEnd);
            if (hold > 0) gain.setValueAtTime(peak, Math.max(attackEnd, start + Math.min(hold, duration - .01)));
            gain.exponentialRampToValueAtTime(.0001, start + duration);
        }

        // Extra layers ride the same pitch sweep and envelope as the authored tone:
        // a detuned unison for body, a sub-octave under low impacts, and an octave
        // sparkle on rising chimes. Each layer is [detune cents, level, wave].
        function layersFor(from, to, wave) {
            const layers = [];
            if (wave !== 'sine') layers.push([8, .42, wave]);
            if (wave !== 'sine' && Math.min(from, to) < 170) layers.push([-1200, .5, 'sine']);
            if (to > from && Math.min(from, to) >= 380) layers.push([1200, .16, 'sine']);
            return layers;
        }

        function connectOut(audio, node, pan) {
            if (pan && typeof audio.createStereoPanner === 'function') {
                const panner = audio.createStereoPanner();
                panner.pan.value = pan;
                node.connect(panner);
                panner.connect(input);
            } else node.connect(input);
        }

        function tone(audio, spec, base, index = 0) {
            const [from, to, duration, delay, level, wave, hold] = spec;
            const start = base + delay;
            const oscillator = audio.createOscillator();
            const gain = audio.createGain();
            oscillator.type = wave;
            oscillator.frequency.setValueAtTime(from, start);
            oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
            envelope(gain.gain, start, duration, level, hold);
            oscillator.connect(gain);
            if (oscillator.detune) {
                for (const [cents, amount, type] of layersFor(from, to, wave)) {
                    const layer = audio.createOscillator(), mix = audio.createGain();
                    layer.type = type;
                    layer.frequency.setValueAtTime(from, start);
                    layer.frequency.exponentialRampToValueAtTime(to, start + duration);
                    layer.detune.value = cents;
                    mix.gain.value = amount;
                    layer.connect(mix); mix.connect(gain);
                    layer.start(start); layer.stop(start + duration + .015);
                }
            }
            // Multi-tone effects fan out slightly so chords and sweeps read as width.
            connectOut(audio, gain, PANS[index % PANS.length]);
            oscillator.start(start);
            oscillator.stop(start + duration + .015);
        }

        function noise(audio, spec, base) {
            const [duration, level, cutoff] = spec;
            const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
            const samples = buffer.getChannelData(0);
            for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
            const source = audio.createBufferSource();
            const filter = audio.createBiquadFilter();
            const gain = audio.createGain();
            source.buffer = buffer;
            filter.type = 'lowpass';
            filter.frequency.value = cutoff;
            envelope(gain.gain, base, duration, level);
            source.connect(filter);
            filter.connect(gain);
            gain.connect(input);
            source.start(base);
            source.stop(base + duration + .015);
        }

        function play(name, delay = 0) {
            if (muted || !Object.prototype.hasOwnProperty.call(EFFECTS, name)) return;
            const effect = EFFECTS[name];
            const now = Date.now();
            if (effect.minGap && now - (lastPlayed.get(name) ?? -Infinity) < effect.minGap) return;
            const audio = getContext();
            if (!audio) return;
            resume();
            try {
                const start = audio.currentTime + .005 + (Number.isFinite(delay) ? Math.max(0, Math.min(delay, 1)) : 0);
                voiceEnds = voiceEnds.filter(end => end > audio.currentTime);
                const needed = effect.tones.length + (effect.noise ? 1 : 0);
                if (voiceEnds.length + needed > 40) return; // Bound dense multiball/polyphonic bursts.
                effect.tones.forEach((spec, index) => tone(audio, spec, start, index));
                if (effect.noise) noise(audio, effect.noise, start);
                effect.tones.forEach(spec => voiceEnds.push(start + spec[3] + spec[2] + .015));
                if (effect.noise) voiceEnds.push(start + effect.noise[0] + .015);
                lastPlayed.set(name, now);
            } catch { /* Audio failure must never stop a game or payment flow. */ }
        }

        function toggleMuted() {
            muted = !muted;
            try { localStorage.setItem(storageKey, muted ? '1' : '0'); } catch { /* Keep current page preference. */ }
            updateButton();
            if (!muted) play('confirm');
        }

        toggleButton.addEventListener('click', toggleMuted);
        updateButton();
        function musicOutput() {
            const audio = getContext();
            return audio ? { context: audio, destination: mix || audio.destination } : null;
        }
        return Object.freeze({ play, toggleMuted, isMuted: () => muted, resume, musicOutput });
    }

    window.CashArcadeAudio = Object.freeze({ create });
})();
