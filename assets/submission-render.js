/* Shared article renderer for the preview, the clipboard and downloaded manuscripts. */
(() => {
  'use strict';
  const vendor = new URL('submission-vendor/', document.currentScript.src);
  const typefaces={
    optima:'Optima,"Microsoft YaHei",PingFangSC-regular,serif',
    sans:'-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif',
    serif:'"Songti SC","STSong","SimSun","Noto Serif CJK SC",serif',
    kai:'"Kaiti SC","STKaiti","KaiTi","Songti SC",serif',
    mono:'ui-monospace,SFMono-Regular,Consolas,"Microsoft YaHei",monospace'
  };
  const defaultTheme = 'iris';
  const themes = {
    'cedar-table':{ink:'#2a2c3b',accent:'#205852',pale:'#F0F8F7',line:'#B3D6CB',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'folio',sectionAlign:'center',sectionNumber:'chinese',subStyle:'marker',paperPattern:'plain',
      modules:{table:'three-lines',caption:'caption-rule',emphasis:'pencil',code:'paper',quote:'card',divider:'pair',qa:'faq',image:'proof'}},
    'quartz-table':{ink:'#2a2c3b',accent:'#654594',pale:'#F6F1FB',line:'#CFBDE6',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'rail',sectionAlign:'left',sectionNumber:'padded',subStyle:'sidebar',paperPattern:'squares',
      modules:{table:'stripe',caption:'backdrop',emphasis:'mark',code:'stripe',quote:'bracket',divider:'points',qa:'reply',image:'slide'}},
    'contrast-table':{ink:'#2a2c3b',accent:'#8E3040',pale:'#FBF2F1',line:'#DCB7BC',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'foot',sectionAlign:'left',sectionNumber:'decimal',subStyle:'plain',paperPattern:'plain',
      modules:{table:'header',caption:'center',emphasis:'tag',code:'night',quote:'note',divider:'double',qa:'dialog',image:'ground'}},
    'atlas-table':{ink:'#2a2c3b',accent:'#275C86',pale:'#EAF5FC',line:'#9DBDDA',heading:typefaces.serif,
      titleAlign:'right',sectionStyle:'index',sectionAlign:'right',sectionNumber:'padded',subStyle:'margin',paperPattern:'margin',
      modules:{table:'first',caption:'ticket',emphasis:'accent',code:'top',quote:'aside',divider:'start',qa:'seminar',image:'rim'}},
    'delta-table':{ink:'#2a2c3b',accent:'#8D500F',pale:'#FBF5E8',line:'#E6C993',heading:typefaces.mono,
      titleAlign:'left',sectionStyle:'corner',sectionAlign:'left',sectionNumber:'decimal',subStyle:'foot',paperPattern:'dots',
      modules:{table:'compact',caption:'left',emphasis:'pencil',code:'dashed',quote:'fold',divider:'short',qa:'faq',image:'proof'}},
    'coast-table':{ink:'#2a2c3b',accent:'#2E6070',pale:'#EDF7F9',line:'#ABCCD4',heading:typefaces.sans,
      titleAlign:'center',sectionStyle:'stitch',sectionAlign:'center',sectionNumber:'none',subStyle:'stitch',paperPattern:'wash',
      modules:{table:'dash',caption:'bracket',emphasis:'dotted',code:'lines',quote:'dash',divider:'dotline',qa:'reply',image:'slide'}},
    'torch-lab':{ink:'#2a2c3b',accent:'#254C83',pale:'#EEF3FA',line:'#B2C8E8',heading:typefaces.mono,
      titleAlign:'left',sectionStyle:'reverse',sectionAlign:'left',sectionNumber:'padded',subStyle:'marker',paperPattern:'plain',
      modules:{table:'open',caption:'left',emphasis:'wash',code:'night',quote:'alert',divider:'rule',qa:'dialog',image:'ground'}},
    'pine-lab':{ink:'#2a2c3b',accent:'#135F49',pale:'#EFF9F5',line:'#99CAB7',heading:typefaces.mono,
      titleAlign:'left',sectionStyle:'margin',sectionAlign:'left',sectionNumber:'decimal',subStyle:'sidebar',paperPattern:'plain',
      modules:{table:'three-lines',caption:'caption-rule',emphasis:'pencil',code:'shell',quote:'memo',divider:'short',qa:'seminar',image:'rim'}},
    'orange-lab':{ink:'#2a2c3b',accent:'#975018',pale:'#FFF4E9',line:'#E8C8A6',heading:typefaces.sans,
      titleAlign:'center',sectionStyle:'marker',sectionAlign:'center',sectionNumber:'none',subStyle:'plain',paperPattern:'edges',
      modules:{table:'stripe',caption:'left',emphasis:'tag',code:'top',quote:'memo',divider:'block',qa:'faq',image:'proof'}},
    'lilac-lab':{ink:'#2a2c3b',accent:'#71448A',pale:'#F7F2FA',line:'#D2BADF',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'capsule',sectionAlign:'left',sectionNumber:'padded',subStyle:'margin',paperPattern:'tint',
      modules:{table:'grid',caption:'center',emphasis:'double',code:'soft',quote:'card',divider:'dashed',qa:'reply',image:'slide'}},
    'ash-lab':{ink:'#2a2c3b',accent:'#3F515C',pale:'#F3F7FA',line:'#C4D1D9',heading:typefaces.mono,
      titleAlign:'left',sectionStyle:'rules',sectionAlign:'left',sectionNumber:'none',subStyle:'foot',paperPattern:'notebook',
      modules:{table:'three-lines',caption:'serif',emphasis:'dotted',code:'paper',quote:'outline',divider:'pair',qa:'dialog',image:'ground'}},
    'berry-lab':{ink:'#2a2c3b',accent:'#8E3E60',pale:'#FEF2F7',line:'#E2B0C3',heading:typefaces.sans,
      titleAlign:'right',sectionStyle:'badge',sectionAlign:'right',sectionNumber:'decimal',subStyle:'stitch',paperPattern:'cross',
      modules:{table:'first',caption:'right',emphasis:'label',code:'dashed',quote:'ticket',divider:'points',qa:'seminar',image:'rim'}},
    'persimmon-note':{ink:'#2a2c3b',accent:'#983A26',pale:'#FCF0EB',line:'#E8AC9C',heading:typefaces.serif,
      titleAlign:'left',sectionStyle:'foot',sectionAlign:'left',sectionNumber:'none',subStyle:'marker',paperPattern:'edges',
      modules:{table:'open',caption:'serif',emphasis:'label',code:'top',quote:'fold',divider:'end',qa:'faq',image:'proof'}},
    'sage-note':{ink:'#2a2c3b',accent:'#4A6130',pale:'#F4F8EA',line:'#BFCDA4',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'band',sectionAlign:'center',sectionNumber:'chinese',subStyle:'sidebar',paperPattern:'tint',
      modules:{table:'stripe',caption:'left',emphasis:'wash',code:'stripe',quote:'memo',divider:'start',qa:'reply',image:'slide'}},
    'night-note':{ink:'#2a2c3b',accent:'#304877',pale:'#EFF3F9',line:'#B3C5DF',heading:typefaces.serif,
      titleAlign:'left',sectionStyle:'folio',sectionAlign:'left',sectionNumber:'padded',subStyle:'plain',paperPattern:'plain',
      modules:{table:'three-lines',caption:'ticket',emphasis:'double',code:'night',quote:'rules',divider:'pair',qa:'dialog',image:'ground'}},
    'aurora-note':{ink:'#2a2c3b',accent:'#665194',pale:'#F4F0FC',line:'#C9B2EE',heading:typefaces.sans,
      titleAlign:'center',sectionStyle:'bookend',sectionAlign:'center',sectionNumber:'none',subStyle:'margin',paperPattern:'wash',
      modules:{table:'grid',caption:'backdrop',emphasis:'mark',code:'soft',quote:'card',divider:'short',qa:'seminar',image:'rim'}},
    'ocean-note':{ink:'#2a2c3b',accent:'#146675',pale:'#F0F9FA',line:'#ABD4D8',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'index',sectionAlign:'left',sectionNumber:'decimal',subStyle:'foot',paperPattern:'plain',
      modules:{table:'header',caption:'bracket',emphasis:'tag',code:'lines',quote:'bracket',divider:'dotline',qa:'faq',image:'proof'}},
    'petal-note':{ink:'#2a2c3b',accent:'#874662',pale:'#FAF0F4',line:'#E0BACC',heading:typefaces.serif,
      titleAlign:'right',sectionStyle:'docket',sectionAlign:'right',sectionNumber:'none',subStyle:'stitch',paperPattern:'dots',
      modules:{table:'first',caption:'center',emphasis:'dotted',code:'paper',quote:'outline',divider:'dashed',qa:'reply',image:'slide'}},
    thermalgrid:{ink:'#352729',accent:'#963C37',pale:'#FFF4EF',line:'#E0AA91',heading:typefaces.sans,
      titleAlign:'center',sectionStyle:'bookend',sectionAlign:'center',sectionNumber:'padded',subStyle:'marker',paperPattern:'plain',
      modules:{image:'gallery',quote:'bracket',divider:'short',qa:'rail'}},
    prismatics:{ink:'#213B41',accent:'#126575',pale:'#ECF8F8',line:'#97CED6',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'docket',sectionAlign:'left',sectionNumber:'none',subStyle:'sidebar',paperPattern:'squares',
      modules:{image:'mat',quote:'ticket',divider:'dashed',qa:'box'}},
    proofprint:{ink:'#372F29',accent:'#684536',pale:'#FBF3E9',line:'#D9B993',heading:typefaces.serif,
      titleAlign:'right',sectionStyle:'folio',sectionAlign:'right',sectionNumber:'chinese',subStyle:'plain',paperPattern:'tint',
      modules:{image:'album',quote:'aside',divider:'end',qa:'interview'}},
    blueslate:{ink:'#203452',accent:'#225BA2',pale:'#EDF4FF',line:'#9BBCF2',heading:typefaces.mono,
      titleAlign:'left',sectionStyle:'step',sectionAlign:'left',sectionNumber:'decimal',subStyle:'underline',paperPattern:'grid',
      modules:{image:'offset',quote:'lead',divider:'stitch',qa:'indent'}},
    moonchart:{ink:'#302B45',accent:'#514086',pale:'#F4F0FF',line:'#C5B4EB',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'capsule',sectionAlign:'center',sectionNumber:'none',subStyle:'plain',paperPattern:'wash',
      modules:{image:'soft',quote:'card',divider:'points',qa:'bubble'}},
    fieldlens:{ink:'#303E2C',accent:'#496638',pale:'#F2F7EB',line:'#ADBE93',heading:typefaces.kai,
      titleAlign:'left',sectionStyle:'marker',sectionAlign:'left',sectionNumber:'chinese',subStyle:'underline',paperPattern:'margin',
      modules:{image:'polaroid',quote:'aside',divider:'start',qa:'brief'}},
    fieldstrip:{ink:'#402731',accent:'#7F3456',pale:'#FBF1F6',line:'#E5ACC3',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'rules',sectionAlign:'center',sectionNumber:'padded',subStyle:'marker',paperPattern:'plain',
      modules:{image:'film',quote:'rules',divider:'double',qa:'thread'}},
    oceansection:{ink:'#213B3E',accent:'#166565',pale:'#E8F7F7',line:'#A2D3CA',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'cap',sectionAlign:'left',sectionNumber:'none',subStyle:'bookend',paperPattern:'diagonal',
      modules:{image:'edge',quote:'alert',divider:'band',qa:'underline'}},
    replyroom:{ink:'#3A294E',accent:'#7046A0',pale:'#F6EFFF',line:'#C6AFE5',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'badge',sectionAlign:'left',sectionNumber:'none',subStyle:'marker',paperPattern:'dots',
      modules:{image:'soft',quote:'card',divider:'points',qa:'bubble'}},
    interlinear:{ink:'#233C4F',accent:'#215E8C',pale:'#EEF7FC',line:'#A2CBE5',heading:typefaces.sans,
      titleAlign:'left',sectionStyle:'rail',sectionAlign:'left',sectionNumber:'padded',subStyle:'plain',paperPattern:'plain',
      modules:{image:'edge',quote:'note',divider:'short',qa:'rail'}},
    dialogue:{ink:'#3A322D',accent:'#944332',pale:'#FCF3F0',line:'#DAAEA1',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'folio',sectionAlign:'center',sectionNumber:'none',subStyle:'docket',paperPattern:'ruled',
      modules:{image:'mat',quote:'bracket',divider:'double',qa:'interview'}},
    mailroom:{ink:'#21362D',accent:'#327056',pale:'#EFF9F3',line:'#9DC8B1',heading:typefaces.kai,
      titleAlign:'right',sectionStyle:'docket',sectionAlign:'right',sectionNumber:'none',subStyle:'plain',paperPattern:'margin',
      modules:{image:'polaroid',quote:'ticket',divider:'stitch',qa:'box'}},
    footlights:{ink:'#3D3324',accent:'#875610',pale:'#FDF5E2',line:'#E5C177',heading:typefaces.sans,
      titleAlign:'center',sectionStyle:'cap',sectionAlign:'center',sectionNumber:'decimal',subStyle:'corner',paperPattern:'wash',
      modules:{image:'film',quote:'alert',divider:'band',qa:'brief'}},
    pencilmark:{ink:'#282F3D',accent:'#405168',pale:'#F1F4FA',line:'#ADBCCC',heading:typefaces.serif,
      titleAlign:'left',sectionStyle:'step',sectionAlign:'left',sectionNumber:'chinese',subStyle:'plain',paperPattern:'squares',
      modules:{image:'gallery',quote:'rules',divider:'dashed',qa:'underline'}},
    mentorhour:{ink:'#412B39',accent:'#74405D',pale:'#FBF1F7',line:'#DBB6CE',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'bookend',sectionAlign:'center',sectionNumber:'padded',subStyle:'rail',paperPattern:'plain',
      modules:{image:'album',quote:'lead',divider:'start',qa:'indent'}},
    logstream:{ink:'#272F53',accent:'#435394',pale:'#F1F3FF',line:'#B1BDE8',heading:typefaces.mono,
      titleAlign:'left',sectionStyle:'corner',sectionAlign:'left',sectionNumber:'decimal',subStyle:'folio',paperPattern:'dots',
      modules:{image:'offset',quote:'note',divider:'end',qa:'thread'}},
    journal: {ink:'#202d42', accent:'#245990', pale:'#edf4fa', line:'#b4cbdf', heading:'sans-serif'},
    ink: {ink:'#292721', accent:'#735443', pale:'#f5f1ec', line:'#cfc2b5', heading:'"Songti SC","Noto Serif CJK SC",serif'},
    forest: {ink:'#243930', accent:'#246550', pale:'#edf5ef', line:'#a8c9b5', heading:'sans-serif'},
    iris: {ink:'#342f40', accent:'#6746a0', pale:'#f3eef9', line:'#c9bcdd', heading:'"Songti SC","Noto Serif CJK SC",serif', motif:'underline'},
    ximengblue:{
      ink:'#252525',accent:'#245aa1',pale:'#f4f8fe',line:'#a9cafa',heading:typefaces.sans,bodyFace:'sans',
      paperInset:'10px 8px 14px',frameImageParagraphs:true,
      headings:{
        1:{style:'plain',align:'center'},
        2:{style:'fade',align:'left',numbering:'padded',size:17,leading:32/17,margin:'21px 0 12px'},
        3:{style:'plain',numbering:'outline',size:17,leading:1.58,color:'#203e67',margin:'17px 0 9px'}
      },
      blocks:{
        h2:'letter-spacing:.64px;',h3:'font-weight:650;letter-spacing:.15px;',
        p:'margin:10px 0 12px;line-height:1.85;text-indent:0;letter-spacing:.15px;',
        blockquote:'margin:12px 0;padding:11px 12px;border:0;background:#f4f8fe;color:#383838;line-height:1.85;',
        ul:'margin:10px 0 12px;padding-left:1.18em;line-height:1.78;',
        ol:'margin:10px 0 12px;padding-left:1.5em;line-height:1.78;',
        li:'margin:0 0 8px;line-height:1.78;text-align:left;',
        figure:'margin:14px auto 6px;text-align:center;line-height:0;',
        figcaption:'margin:6px 0 15px;font-size:15px;line-height:1.65;letter-spacing:.1px;color:#383838;text-align:left;',
        hr:'margin:14px auto 12px;border-top:1px solid #d1e2f7;'
      },
      quoteParagraph:'margin:0;line-height:1.85;text-align:justify;'
    },
    ximengyellow:{
      ink:'#3a3a3a',accent:'#edb827',pale:'#fff5e3',line:'#ffda92',
      heading:typefaces.optima,bodyFace:'optima',paperInset:'0 4px',frameImageParagraphs:true,
      headings:{
        1:{style:'plain',align:'center'},
        2:{style:'plain',align:'center',numbering:'decimal',size:18,leading:1.5,margin:'30px 0 15px'},
        3:{style:'sidebar',size:17,leading:1.8,color:'#222222',margin:'30px 0 15px',
          border:'3px solid rgba(255,177,27,.49)',inset:'20px'}
      },
      blocks:{
        p:'margin:0;padding:8px 0;line-height:2.1;letter-spacing:0;text-indent:0;',
        strong:'color:#000;',b:'color:#000;',a:'color:#d6a841;text-decoration:none;',
        blockquote:'margin:20px 0;padding:10px 10px 10px 20px;border-left:3px solid rgba(255,177,27,.62);background:rgba(255,245,227,.27);line-height:1.5;text-align:left;',
        ul:'margin:8px 0;padding-left:25px;line-height:1.5;',ol:'margin:8px 0;padding-left:25px;line-height:1.5;',
        li:'margin:5px 0;line-height:1.8;font-weight:400;letter-spacing:0;',
        figure:'margin:0;padding:0;text-align:center;',th:'color:#664711;',code:'color:#664711;'
      },
      quoteParagraph:'line-height:1.8;text-align:left;'
    },
    vermilion: {ink:'#3c2e2c', accent:'#923e35', pale:'#fcf1ed', line:'#dcb8ab', heading:'"Songti SC","Noto Serif CJK SC",serif', motif:'double'},
    ocean: {ink:'#253841', accent:'#146676', pale:'#edf6f7', line:'#a5cbd1', heading:'sans-serif', motif:'band'},
    amber: {ink:'#3b3329', accent:'#815311', pale:'#fbf4df', line:'#d8c48d', heading:'sans-serif', motif:'rule'},
    cobalt: {ink:'#243145', accent:'#244bab', pale:'#edf2ff', line:'#b7c8ed', heading:'sans-serif', sectionStyle:'sidebar', sectionNumber:'decimal'},
    plum: {ink:'#3e303a', accent:'#843e71', pale:'#faeff6', line:'#dfbed3', heading:'"Songti SC","Noto Serif CJK SC",serif', sectionStyle:'badge', sectionAlign:'center'},
    graphite: {ink:'#2e343a', accent:'#374553', pale:'#f0f3f5', line:'#b9c4cc', heading:'sans-serif', sectionStyle:'underline', sectionNumber:'chinese'},
    celadon: {ink:'#293b39', accent:'#34695f', pale:'#eaf4ef', line:'#b3ccc2', heading:'"Songti SC","Noto Serif CJK SC",serif', sectionStyle:'plain', sectionAlign:'center', sectionNumber:'chinese', paperPattern:'tint'},
    blueprint: {ink:'#243744', accent:'#185880', pale:'#e5f0f8', line:'#acc8dc', heading:'sans-serif', sectionStyle:'band', sectionNumber:'decimal', paperPattern:'grid'},
    terracotta: {ink:'#413028', accent:'#92502e', pale:'#f8eee5', line:'#d8b99e', heading:'"Songti SC","Noto Serif CJK SC",serif', sectionStyle:'badge', sectionNumber:'decimal'},
    berry: {ink:'#3c2b36', accent:'#95334d', pale:'#f9eaf0', line:'#dfb2bf', heading:'sans-serif', sectionStyle:'underline', sectionAlign:'center', paperPattern:'dots'},
    review: {
      ink:'#302d29',accent:'#794831',pale:'#f8f1e8',line:'#cdb8a6',heading:typefaces.serif,bodyFace:'serif',
      titleStyle:'plain',titleAlign:'center',sectionStyle:'plain',sectionAlign:'center',sectionNumber:'chinese',
      blocks:{
        p:'margin:0 0 18px;line-height:1.95;',
        blockquote:'margin:24px 4%;padding:12px 0;border:0;border-top:1px solid #cdb8a6;border-bottom:1px solid #cdb8a6;background:transparent;',
        th:'border:0;border-bottom:2px solid #794831;background:transparent;',
        td:'border:0;border-bottom:1px solid #cdb8a6;',
        hr:'width:23%;margin:27px auto;border-top:3px double #794831;'
      }
    },
    briefing: {
      ink:'#222a36',accent:'#274992',pale:'#edf2fa',line:'#b8c8e1',heading:typefaces.sans,
      titleStyle:'sidebar',sectionStyle:'band',sectionNumber:'decimal',
      blocks:{
        p:'margin:0 0 10px;line-height:1.72;',li:'margin:2px 0;line-height:1.65;',
        blockquote:'margin:12px 0;padding:8px 12px;border:0;border-top:3px solid #274992;',
        table:'margin:12px 0;',th:'padding:5px 7px;background:#274992;color:#ffffff;border:1px solid #274992;',
        td:'padding:5px 7px;',hr:'margin:16px 0;border-top:2px solid #274992;'
      }
    },
    protocol: {
      ink:'#23362f',accent:'#295f48',pale:'#edf4ed',line:'#b5cab7',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'badge',sectionNumber:'decimal',subStyle:'sidebar',
      blocks:{
        blockquote:'border:1px dashed #5c8066;border-radius:4px;padding:12px 14px;background:#f4f8f3;',
        pre:'background:#22392f;color:#f2f6ef;border:0;border-left:4px solid #8bb697;',
        ul:'list-style-type:square;',li:'margin:8px 0;',
        th:'background:#e3eee2;border:1px solid #8da693;',hr:'border-top:1px dashed #5c8066;'
      }
    },
    atlas: {
      ink:'#272a30',accent:'#794638',pale:'#f6f0eb',line:'#c8b5a8',heading:typefaces.sans,
      titleStyle:'underline',sectionStyle:'plain',sectionAlign:'right',sectionNumber:'decimal',frameImageParagraphs:true,
      blocks:{
        p:'margin:0 0 17px;line-height:1.8;',
        figure:'margin:24px 0;padding:8px;box-sizing:border-box;border:1px solid #c8b5a8;background:#fff;',
        figcaption:'margin:8px 0 0;padding:6px 0 0;border-top:1px solid #c8b5a8;text-align:left;color:#65493e;',
        blockquote:'padding:4px 12px 4px 0;background:transparent;border:0;border-right:3px solid #794638;',
        hr:'width:15%;margin:22px 0 22px auto;border-top:3px solid #794638;'
      }
    },
    letter: {
      ink:'#393033',accent:'#804958',pale:'#faf1ed',line:'#d4b8b8',heading:typefaces.serif,bodyFace:'kai',
      titleStyle:'plain',sectionStyle:'plain',subStyle:'plain',paperPattern:'tint',paperInset:'12px 4%',paragraphIndent:'2em',
      blocks:{
        p:'margin:0 0 14px;line-height:1.95;',
        blockquote:'margin:18px 3%;border:0;border-left:1px solid #ad8a92;background:transparent;',
        figcaption:'color:#785c64;',hr:'width:30%;margin:24px 0;border-top:1px dashed #ad8a92;'
      }
    },
    proceedings: {
      ink:'#242b33',accent:'#394c5b',pale:'#f0f2f3',line:'#aab2b7',heading:typefaces.serif,bodyFace:'serif',
      titleStyle:'plain',titleAlign:'center',sectionStyle:'underline',sectionNumber:'decimal',subStyle:'plain',
      blocks:{
        p:'margin:0 0 11px;line-height:1.75;',li:'margin:3px 0;line-height:1.65;',
        blockquote:'background:transparent;margin:14px 5%;padding:0 10px;border-left:2px solid #828c91;',
        table:'border-top:2px solid #394c5b;border-bottom:2px solid #394c5b;',
        th:'padding:6px 8px;border:0;border-bottom:1px solid #394c5b;background:transparent;color:#242b33;',
        td:'padding:5px 8px;border:0;',caption:'font-weight:700;color:#394c5b;',
        figcaption:'text-align:left;color:#394c5b;',hr:'border-top:1px solid #394c5b;'
      }
    },
    databrief: {
      ink:'#25384a',accent:'#245368',pale:'#eaf3f4',line:'#b6cdd0',heading:typefaces.sans,
      sectionStyle:'underline',subStyle:'badge',stripeRows:'#eff5f5',
      blocks:{
        table:'border-top:3px solid #245368;border-bottom:1px solid #77949d;font-variant-numeric:tabular-nums;',
        th:'border:0;border-bottom:1px solid #77949d;background:#fff;padding:9px 6px;',
        td:'border:0;padding:7px 6px;',blockquote:'border:0;border-top:1px solid #77949d;padding:9px 0;background:transparent;'
      }
    },
    interview: {
      ink:'#372735',accent:'#773456',pale:'#f8eef1',line:'#cfacbb',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'badge',subStyle:'plain',
      blocks:{
        blockquote:'margin:16px 8% 14px 0;padding:10px 14px;border:1px solid #cfacbb;border-radius:13px 13px 13px 0;background:#f8eef1;',
        p:'margin:0 0 16px;line-height:1.9;',hr:'margin:21px 0 21px auto;width:26%;border-top:2px dotted #cfacbb;'
      }
    },
    logbook: {
      ink:'#303e34',accent:'#416343',pale:'#edf3eb',line:'#bdcbb8',heading:typefaces.sans,
      sectionStyle:'sidebar',subStyle:'plain',
      blocks:{
        ol:'margin:15px 0 20px 6px;padding:0 0 0 2.3em;border-left:2px solid #799774;list-style-type:decimal-leading-zero;',
        li:'margin:0;padding:7px 0;border-bottom:1px dashed #bdcbb8;',
        blockquote:'background:transparent;border:1px solid #bdcbb8;padding:10px 14px;',
        hr:'width:32%;margin:22px 0;border-top:2px dashed #799774;'
      }
    },
    glossary: {
      ink:'#282f43',accent:'#485881',pale:'#edf0f8',line:'#b9c1d5',heading:typefaces.serif,
      sectionStyle:'plain',sectionNumber:'chinese',subStyle:'band',
      blocks:{
        p:'margin:0 0 14px;line-height:1.9;',blockquote:'margin:7px 0 17px 1em;padding:1px 10px;border:0;border-left:2px solid #b9c1d5;background:transparent;',
        code:'border:1px solid #b9c1d5;border-radius:4px;padding:1px 4px;',
        hr:'width:100%;margin:18px 0;border-top:1px dotted #9ba4bf;'
      }
    },
    reference: {
      ink:'#343132',accent:'#665049',pale:'#f4f0eb',line:'#cabfb6',heading:typefaces.serif,bodyFace:'serif',
      titleStyle:'plain',sectionStyle:'underline',subStyle:'plain',
      blocks:{
        ol:'padding-left:2.2em;list-style-type:upper-roman;',
        li:'margin:0 0 12px;padding:0 0 9px 4px;border-bottom:1px solid #cabfb6;line-height:1.75;',
        a:'text-decoration:underline;text-underline-offset:3px;',
        blockquote:'padding:8px 13px;margin:12px 0 18px;border:0;border-left:3px double #8c776c;background:transparent;'
      }
    },
    lesson: {
      ink:'#302d3b',accent:'#614479',pale:'#f4eef7',line:'#cbbad5',heading:typefaces.serif,
      titleStyle:'plain',sectionStyle:'band',sectionNumber:'chinese',subStyle:'sidebar',bodyFace:'serif',
      blocks:{
        blockquote:'margin:16px 0;padding:12px 15px;border:0;border-left:5px double #8c709c;border-bottom:1px solid #cbbad5;background:#f8f4fa;',
        ol:'padding-left:2em;list-style-type:upper-alpha;',
        pre:'border:0;border-top:1px solid #cbbad5;border-bottom:1px solid #cbbad5;background:#fff;',
        hr:'width:36%;margin:25px auto;border-top:3px double #8c709c;'
      }
    },
    ablation: {
      ink:'#243640',accent:'#21556e',pale:'#e9f3f6',line:'#aec8d3',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'rules',subStyle:'plain',stripeRows:'#eff5f7',
      blocks:{
        table:'border-top:2px solid #21556e;font-variant-numeric:tabular-nums;',
        th:'background:#21556e;color:white;border:1px solid #21556e;padding:7px;',
        td:'border:0;border-right:1px solid #cadbe2;padding:8px 7px;',
        blockquote:'border:0;border-bottom:2px dotted #6995a9;background:transparent;padding:5px 0 10px;'
      }
    },
    replica: {
      ink:'#283729',accent:'#3b613c',pale:'#eff5e9',line:'#a3b99b',heading:typefaces.sans,
      sectionStyle:'frame',subStyle:'sidebar',
      blocks:{
        ul:'list-style-type:square;padding-left:1.7em;',li:'margin:7px 0;padding:5px 10px;border:1px solid #c7d5bd;border-radius:4px;background:#fafcf8;',
        pre:'background:#253929;color:#f2f8ee;border:0;border-top:3px solid #77916c;',
        blockquote:'border:1px dashed #77916c;background:transparent;'
      }
    },
    walkthrough: {
      ink:'#2d3142',accent:'#453f88',pale:'#f1effa',line:'#c4bedf',heading:typefaces.sans,
      sectionStyle:'corner',sectionNumber:'decimal',subStyle:'plain',
      blocks:{
        pre:'background:#262539;color:#f3f0ff;border:0;border-left:5px solid #a19add;border-radius:0 6px 6px 0;padding:15px 12px;',
        code:'border-bottom:1px solid #aca3d2;',ol:'list-style-type:lower-alpha;',
        blockquote:'border:0;border-top:1px dotted #978db7;background:transparent;padding:10px 0;'
      }
    },
    datasheet: {
      ink:'#2d3536',accent:'#30625c',pale:'#e9f1ef',line:'#b7cdc8',heading:typefaces.sans,
      titleStyle:'sidebar',sectionStyle:'badge',subStyle:'plain',rowLabels:true,
      blocks:{
        table:'border:1px solid #a2beb7;',th:'padding:8px;color:#fff;background:#30625c;border:1px solid #587e76;',
        td:'padding:8px;border:1px solid #c3d5cf;',blockquote:'background:transparent;border:0;border-top:3px double #8dae9f;'
      }
    },
    pipeline: {
      ink:'#35332e',accent:'#795721',pale:'#faf1db',line:'#d9c59d',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'corner',sectionNumber:'chinese',subStyle:'band',
      blocks:{
        ol:'padding-left:2.1em;list-style-type:decimal-leading-zero;',li:'margin:6px 0 6px 2px;padding:4px 11px;border-left:3px solid #bf9b5e;background:#fbf7ed;',
        blockquote:'padding:8px 14px;border:0;border-right:3px solid #9f813f;',
        hr:'width:24%;margin:22px 0;border-top:2px solid #9f813f;'
      }
    },
    gallerynote: {
      ink:'#36333d',accent:'#694c7a',pale:'#f3eef6',line:'#c9b8ce',heading:typefaces.serif,
      titleAlign:'center',sectionStyle:'rules',sectionAlign:'center',subStyle:'plain',frameImageParagraphs:true,
      blocks:{
        figure:'padding:6px 6px 12px;margin:24px 0;border:0;border-bottom:3px double #9e82aa;background:#f6f2f8;',
        figcaption:'margin:8px 4px 0;text-align:left;',blockquote:'margin:16px 5%;padding:3px 10px;border:0;border-left:2px solid #baa6c1;background:transparent;'
      }
    },
    synopsis: {
      ink:'#35312c',accent:'#775134',pale:'#f8f1e8',line:'#cbbba5',heading:typefaces.serif,bodyFace:'serif',
      titleStyle:'plain',titleAlign:'center',sectionStyle:'rules',sectionNumber:'chinese',subStyle:'plain',
      blocks:{
        ol:'list-style-type:lower-roman;',p:'margin:0 0 17px;line-height:1.94;',
        blockquote:'margin:18px 5%;padding:12px 8px;border:0;border-top:3px double #ab8d6b;border-bottom:3px double #ab8d6b;background:transparent;',
        hr:'width:20%;margin:24px auto;border-top:1px solid #95744e;'
      }
    },
    questions: {
      ink:'#343346',accent:'#524675',pale:'#f4f0f8',line:'#cfc2df',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'plain',subStyle:'frame',
      blocks:{
        blockquote:'margin:9px 0 20px 14px;padding:8px 12px;border:0;border-left:1px solid #a494b4;background:#f6f2f8;',
        ul:'list-style-type:circle;',li:'padding:2px 0;',hr:'border-top:1px dotted #a494b4;'
      }
    },
    fieldbook: {
      ink:'#30392e',accent:'#4d623d',pale:'#f0f3e7',line:'#bdc9ab',heading:typefaces.serif,bodyFace:'kai',
      sectionStyle:'sidebar',subStyle:'badge',paperPattern:'ruled',paperInset:'10px 4%',
      blocks:{
        blockquote:'margin:14px 0 18px 5%;border:0;border-left:2px solid #85966f;background:#fafbf6;padding:7px 11px;',
        ol:'list-style-type:decimal-leading-zero;',figcaption:'text-align:right;color:#516647;',hr:'width:40%;margin:20px 0;border-top:1px dashed #85966f;'
      }
    },
    rebuttal: {
      ink:'#3b3033',accent:'#854050',pale:'#fbf0f1',line:'#d4b0b8',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'underline',sectionNumber:'decimal',subStyle:'corner',
      blocks:{
        blockquote:'margin:18px 0 8px;padding:11px 14px;border:0;border-left:5px double #9c5e6b;background:#f9eff1;',
        ol:'list-style-type:lower-alpha;padding-left:2em;',li:'margin:0 0 7px;padding:4px 0;border-bottom:1px dotted #d4b0b8;'
      }
    },
    bulletin: {
      ink:'#39362c',accent:'#76551b',pale:'#fbf2d7',line:'#d6c097',heading:typefaces.sans,
      titleStyle:'frame',titleAlign:'center',sectionStyle:'band',sectionAlign:'center',subStyle:'plain',
      blocks:{
        blockquote:'margin:18px 0;padding:11px;border:1px dashed #b19258;background:#fffbef;',
        th:'background:#76551b;color:white;',hr:'width:100%;margin:18px 0;border-top:3px double #aa8c54;'
      }
    },
    column: {
      ink:'#30383e',accent:'#435b70',pale:'#edf2f5',line:'#bdcbd5',heading:typefaces.serif,bodyFace:'serif',
      titleStyle:'plain',titleAlign:'right',sectionStyle:'plain',sectionAlign:'right',subStyle:'plain',paragraphIndent:'2em',
      blocks:{
        p:'margin:0 0 15px;line-height:2;',blockquote:'margin:22px 8% 22px 0;padding:8px 13px;border:0;border-right:2px solid #71869a;background:transparent;',
        hr:'width:22%;margin:26px 0 26px auto;border-top:2px dotted #71869a;'
      }
    },
    derivation: {
      ink:'#26333a',accent:'#235b70',pale:'#eaf3f6',line:'#afccd4',heading:typefaces.serif,
      sectionStyle:'plain',sectionNumber:'decimal',subStyle:'underline',
      blocks:{
        blockquote:'margin:16px 3%;padding:8px 13px;border:0;border-left:3px double #30758b;border-right:3px double #30758b;background:#f2f8f9;',
        ol:'list-style-type:lower-roman;padding-left:2.15em;',li:'margin:8px 0;padding-left:3px;',
        code:'background:#eaf3f6;border-bottom:1px solid #87adba;',hr:'width:28%;margin:22px auto;border-top:1px solid #638993;'
      }
    },
    failure: {
      ink:'#392e2c',accent:'#974831',pale:'#faeee8',line:'#dcbcac',heading:typefaces.sans,
      sectionStyle:'corner',subStyle:'plain',frameImageParagraphs:true,
      blocks:{
        figure:'margin:18px 0;padding:8px 8px 11px;border:0;border-bottom:4px solid #a9593b;background:#f6ede6;',
        figcaption:'text-align:left;color:#6f4234;margin:7px 0 0;',
        blockquote:'margin:14px 0;padding:10px 13px;border:0;border-left:5px solid #a9593b;border-top:1px dashed #c49580;background:#fcf5ec;',
        ul:'list-style-type:circle;',li:'margin:6px 0;padding-bottom:3px;'
      }
    },
    facing: {
      ink:'#233c3c',accent:'#24615c',pale:'#e7f3ef',line:'#adc9be',heading:typefaces.sans,
      titleStyle:'plain',titleAlign:'center',sectionStyle:'rules',subStyle:'plain',
      comparisonColumns:['#e7f3ef','#fbf1e1'],
      blocks:{
        th:'border:0;border-top:2px solid #46655d;border-bottom:1px solid #8faba1;background:#fff;padding:8px;',
        td:'border:1px solid white;padding:9px 8px;',blockquote:'margin:15px 0;padding:7px 0;border:0;border-bottom:2px dotted #8faba1;background:transparent;'
      }
    },
    bilingual: {
      ink:'#2d2e41',accent:'#4d5085',pale:'#eeeef8',line:'#bfc1dc',heading:typefaces.serif,
      sectionStyle:'underline',subStyle:'plain',
      blocks:{
        blockquote:'margin:20px 0 7px;padding:10px 14px;border:0;border-top:1px solid #696e9d;border-bottom:1px solid #c0c3d9;background:#f2f3fa;font-style:italic;',
        p:'margin:0 0 16px;line-height:1.95;',hr:'width:14%;margin:22px auto;border-top:3px double #777ca1;'
      }
    },
    milestones: {
      ink:'#34352f',accent:'#55613a',pale:'#f0f3e7',line:'#c1c8ae',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'plain',subStyle:'badge',
      blocks:{
        ol:'padding-left:2em;list-style-type:decimal-leading-zero;',li:'margin:0;padding:7px 8px;border-bottom:1px solid #c1c8ae;',
        strong:'padding:1px 5px;border-radius:2px;background:#e8eed9;color:#3c5024;font-weight:700;',
        blockquote:'margin:14px 0;padding:4px 10px;border:0;border-left:2px dotted #87956d;background:transparent;'
      }
    },
    // Structured presets for image papers. Styles are attached to real
    // article elements so that tables and figures travel with the clipboard.
    spectrum:{
      ink:'#203747',accent:'#126580',pale:'#e3f3f7',line:'#a8cdd8',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'index',sectionNumber:'padded',subStyle:'marker',
      comparisonColumns:['#e2f4f6','#fff0df'],
      blocks:{
        blockquote:'padding:12px 15px;border:0;border-left:4px solid #12748a;border-right:4px solid #dc855b;background:#f3f9fa;',
        th:'border:0;border-bottom:2px solid #126580;background:#fff;padding:7px 9px;',
        td:'padding:9px;border:2px solid #fff;',hr:'width:36%;margin:26px auto;border-top:2px solid #d88c68;'
      }
    },
    lightbox:{
      ink:'#292a40',accent:'#554295',pale:'#f1edfc',line:'#c9bfe7',heading:typefaces.serif,
      titleStyle:'plain',titleAlign:'center',sectionStyle:'capsule',sectionAlign:'center',subStyle:'plain',
      frameImageParagraphs:true,
      blocks:{
        figure:'margin:18px 0 20px;padding:10px;border:1px solid #302f51;border-radius:8px;background:#302f51;',
        figcaption:'margin:9px 0 0;color:#e7defa;text-align:center;font-size:13px;',
        blockquote:'margin:16px 0;padding:10px 2%;border:0;border-top:1px solid #c9bfe7;border-bottom:1px solid #c9bfe7;background:#fff;text-align:center;',
        hr:'width:12%;margin:26px auto;border-top:3px double #8b79b4;'
      }
    },
    benchmark:{
      ink:'#253646',accent:'#25537e',pale:'#eaf2fa',line:'#b5cce0',heading:typefaces.sans,
      sectionStyle:'cap',subStyle:'sidebar',rowLabels:true,stripeRows:'#f2f7fa',
      blocks:{
        p:'margin:0 0 12px;line-height:1.75;',table:'font-variant-numeric:tabular-nums;border-bottom:2px solid #25537e;',
        th:'color:#fff;background:#25537e;padding:7px;border:1px solid #25537e;',
        td:'padding:7px;border:0;border-bottom:1px solid #c5d5e1;',
        blockquote:'margin:15px 0;padding:9px 13px;border:1px dashed #799db8;background:#fff;border-radius:6px;'
      }
    },
    optics:{
      ink:'#25372f',accent:'#276448',pale:'#eaf4eb',line:'#b7d7bd',heading:typefaces.serif,
      titleStyle:'rules',titleAlign:'center',sectionStyle:'marker',subStyle:'stamp',paperPattern:'tint',paperInset:'6px 3%',
      blocks:{
        blockquote:'margin:18px 2%;padding:13px;border:1px solid #b7d7bd;border-radius:14px 2px;background:#fff;',
        ol:'padding-left:1.95em;list-style-type:lower-alpha;',li:'margin-bottom:9px;padding-left:4px;',
        strong:'font-weight:700;color:#22523e;border-bottom:1px solid #84b396;'
      }
    },
    notebook:{
      ink:'#2b343f',accent:'#205a6a',pale:'#e8f2f3',line:'#a0c8ce',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'stamp',sectionNumber:'padded',subStyle:'underline',paperPattern:'grid',
      blocks:{
        pre:'border:0;border-top:4px solid #4995a0;border-radius:6px;background:#193743;color:#ecfbfc;',
        code:'font-weight:600;background:#e0f1ef;color:#1b5a61;',
        blockquote:'border:0;border-left:4px solid #5d8291;background:white;padding:9px 14px;',
        ul:'list-style-type:square;padding-left:1.2em;'
      }
    },
    annotation:{
      ink:'#46323b',accent:'#983861',pale:'#fceaf1',line:'#e4b6c9',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'rail',subStyle:'marker',frameImageParagraphs:true,
      blocks:{
        figure:'margin:19px 0;padding:8px 0;border:0;border-top:2px solid #983861;border-bottom:1px dashed #b78295;',
        figcaption:'margin:7px 0 0;color:#823751;text-align:left;',
        ol:'padding-left:2.2em;list-style-type:decimal-leading-zero;',li:'padding:5px 0;margin:0;border-bottom:1px dotted #dfb4c1;',
        blockquote:'border:0;border-radius:0 16px 16px 0;background:#f9eef2;'
      }
    },
    mechanics:{
      ink:'#303344',accent:'#354c8c',pale:'#e9eefb',line:'#bbc8e8',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'index',sectionNumber:'padded',subStyle:'corner',
      blocks:{
        ol:'margin:17px 0;padding:6px 10px 6px 2.25em;border-left:3px solid #5570ae;background:#f3f6fd;',
        li:'margin:5px 0;padding:2px 0 2px 3px;',blockquote:'margin:12px 0;padding:12px;border:1px solid #acbae3;border-radius:8px;background:#fff;',
        th:'background:#364f8b;color:#fff;border:1px solid #364f8b;',hr:'margin:20px 0;border-top:1px dashed #8295c4;'
      }
    },
    fieldtest:{
      ink:'#453728',accent:'#87522a',pale:'#fcf2df',line:'#dec49d',heading:typefaces.sans,
      titleStyle:'sidebar',sectionStyle:'cap',subStyle:'plain',stripeRows:'#fcf5ec',
      blocks:{
        ul:'list-style-type:square;padding-left:1.2em;',li:'margin:8px 0;',
        blockquote:'margin:15px 0;padding:11px 14px;border:0;border-left:4px solid #bc752b;border-bottom:1px solid #dfc095;background:#fff7e7;',
        th:'padding:7px;border:0;border-top:2px solid #80512e;background:transparent;',
        td:'padding:8px;border:0;border-top:1px solid #e4d7c4;'
      }
    },
    opening:{
      ink:'#263731',accent:'#214d45',pale:'#e8f2ed',line:'#a2c3b6',heading:typefaces.serif,bodyFace:'serif',
      titleStyle:'plain',titleAlign:'center',sectionStyle:'stamp',sectionAlign:'center',sectionNumber:'chinese',subStyle:'plain',
      blocks:{
        p:'margin:0 0 18px;line-height:2;',blockquote:'margin:23px 6%;padding:10px 4%;border:0;border-top:3px double #8dac9e;border-bottom:3px double #8dac9e;background:transparent;',
        hr:'width:35%;margin:32px auto;border-top:1px solid #bd934d;'
      }
    },
    digest:{
      ink:'#332f3e',accent:'#723975',pale:'#f6eafa',line:'#d6b4dc',heading:typefaces.sans,
      sectionStyle:'capsule',subStyle:'rail',titleStyle:'plain',titleAlign:'center',
      blocks:{
        p:'margin:0 0 13px;line-height:1.8;',blockquote:'padding:12px 14px;background:#fbf6fc;border:0;border-radius:6px 18px 18px 18px;',
        ul:'list-style-type:circle;',strong:'font-weight:700;color:#723975;',hr:'border:0;border-top:2px dotted #b595be;'
      }
    },
    marginalia:{
      ink:'#402e2d',accent:'#8d392f',pale:'#f9eae6',line:'#e2b8ac',heading:typefaces.serif,
      titleStyle:'underline',sectionStyle:'marker',subStyle:'plain',
      blocks:{
        p:'margin:0 0 17px;line-height:1.95;',blockquote:'margin:21px 0;padding:7px 16px;border:0;border-right:4px solid #b96956;background:#fcf4ee;',
        strong:'font-weight:700;color:#82362f;background:#fcf1e7;border-bottom:1px dotted #b7674c;',
        hr:'width:18%;margin:25px 0 25px auto;border-top:2px solid #b96956;'
      }
    },
    literature:{
      ink:'#35364a',accent:'#454d80',pale:'#eef0ff',line:'#c7c8e3',heading:typefaces.serif,
      titleStyle:'plain',sectionStyle:'rail',sectionNumber:'padded',subStyle:'stamp',
      blocks:{
        ol:'list-style-type:upper-roman;margin:16px 0;padding-left:2.4em;',
        li:'margin:10px 0;padding:0 0 8px 3px;border-bottom:1px solid #d5d7e7;',
        blockquote:'margin:17px 0;padding:10px 14px;border:0;border-left:3px double #454d80;background:#f6f6fc;',
        a:'text-decoration:underline;color:#4e4687;'
      }
    },
    roundtable:{
      ink:'#39342c',accent:'#85422e',pale:'#fcf0e5',line:'#e2bba8',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'stamp',subStyle:'marker',comparisonColumns:['#f9ede3','#e5f2ee'],
      blocks:{
        blockquote:'margin:14px 0;padding:9px 14px;border:0;border-left:4px solid #22655c;border-radius:0 10px 10px 0;background:#edf7f3;',
        th:'text-align:center;padding:8px;border:0;border-bottom:2px solid #946749;background:#fff;',
        td:'padding:10px;border:2px solid #fff;'
      }
    },
    seminar:{
      ink:'#273641',accent:'#2b5275',pale:'#eef4fa',line:'#b7cde0',heading:typefaces.sans,
      titleStyle:'frame',titleAlign:'center',sectionStyle:'index',sectionNumber:'decimal',subStyle:'cap',
      blocks:{
        blockquote:'padding:12px 15px;border:1px solid #adc6db;background:#f3f8fd;border-radius:12px;',
        ul:'padding-left:1.2em;list-style-type:square;',li:'padding-bottom:5px;',hr:'width:40%;margin:20px auto;border-top:2px dotted #93adc1;'
      }
    },
    dispatch:{
      ink:'#263940',accent:'#166258',pale:'#e4f3ed',line:'#a8cbbc',heading:typefaces.sans,
      titleStyle:'plain',sectionStyle:'rail',subStyle:'capsule',rowLabels:true,
      blocks:{
        p:'margin:0 0 10px;line-height:1.7;',blockquote:'border:1px solid #adcabd;border-left:5px solid #216e60;padding:9px 12px;background:#f0f8f3;',
        table:'font-variant-numeric:tabular-nums;',th:'padding:6px 8px;background:#166258;color:#fff;border:1px solid #166258;',
        td:'padding:7px 8px;border:0;border-bottom:1px solid #c3dcd1;'
      }
    },
    postcard:{
      ink:'#41323b',accent:'#80425f',pale:'#f9eef0',line:'#dcbecd',heading:typefaces.serif,bodyFace:'kai',
      titleStyle:'plain',titleAlign:'right',sectionStyle:'marker',sectionAlign:'right',subStyle:'plain',
      paperPattern:'tint',paperInset:'14px 4%',paragraphIndent:'2em',
      blocks:{
        p:'line-height:2;margin:0 0 15px;',blockquote:'margin:15px 3%;padding:11px 15px;background:#fff;border:1px dashed #c69cae;',
        hr:'width:25%;margin:28px 0 28px auto;border-top:3px double #a9617b;'
      }
    },
    errata: {
      ink:'#3a3037',accent:'#84395b',pale:'#f9edf2',line:'#d6b9c5',heading:typefaces.sans,
      sectionStyle:'frame',subStyle:'plain',
      blocks:{
        s:'color:#754856;background:#f8e8eb;text-decoration:line-through;',del:'color:#754856;background:#f8e8eb;text-decoration:line-through;',
        strong:'color:#295549;background:#e4f2e9;border-bottom:1px solid #63947e;font-weight:700;',
        blockquote:'padding:8px 12px;border:1px dotted #b58c9c;background:#fff;',hr:'margin:18px 0;border-top:1px dashed #b58c9c;'
      }
    }
  };
  const blockLooks={
    image:['mat','soft','edge','gallery','film','offset','polaroid','album','rim','proof','ground','slide'],
    quote:['note','ticket','bracket','lead','card','aside','rules','alert','fold','memo','dash','outline'],
    divider:['short','dashed','double','points','start','band','end','stitch','dotline','rule','pair','block'],
    qa:['bubble','rail','underline','box','indent','interview','brief','thread','dialog','faq','reply','seminar'],
    emphasis:['accent','wash','pencil','mark','double','dotted','label','tag'],
    code:['night','paper','stripe','soft','shell','top','dashed','lines'],
    caption:['center','left','right','caption-rule','ticket','backdrop','bracket','serif'],
    table:['three-lines','stripe','header','grid','first','open','compact','dash']
  };
  const paperPatterns=['plain','tint','grid','dots','ruled','diagonal','squares','margin','wash','cross','notebook','edges'];
  const headingChoices = {
    style:['theme','plain','underline','sidebar','band','badge','frame','rules','corner','index','stamp','marker','rail','capsule','cap','bookend','docket','step','folio','foot','margin','reverse','stitch'],
    align:['theme','left','center','right'],
    numbering:['theme','none','decimal','chinese','padded']
  };
  const paragraphChoices={
    align:['justify','left','center','right'],
    leading:['1.5','1.6','1.7','1.75','1.8','1.85','1.9','1.95','2','2.1','2.2'],
    gap:['0','6','9','12','15','18','21','24'],
    tracking:['0','0.025','0.05','0.1'], indent:['0','1','2']
  };
  const colorSetting=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():'theme';
  function typography(input,maxSize) {
    const raw=input?.size, size=typeof raw==='string' && /^\d{2}$/.test(raw)?Number(raw):raw;
    return {font:typeof input?.font==='string' && Object.hasOwn(typefaces,input.font)?input.font:'theme',
      size:Number.isInteger(size)&&size>=12&&size<=maxSize?size:'theme',color:colorSetting(input?.color)};
  }
  function normalizeHeadingStyles(input) {
    const result={};
    for(const level of ['h1','h2','h3','h4']){
      const settings={};
      for(const [key,choices] of Object.entries(headingChoices)){
        const value=input?.[level]?.[key];
        settings[key]=choices.includes(value)?value:'theme';
      }
      result[level]={...settings,...typography(input?.[level],48)};
    }
    result.body=typography(input?.body,28);
    for(const [prop,choices] of Object.entries(paragraphChoices)){
      const value=input?.body?.[prop];
      if(choices.includes(value))result.body[prop]=value;
    }
    const paper=input?.paper;
    result.paper={pattern:paperPatterns.includes(paper?.pattern)?paper.pattern:'theme',color:colorSetting(paper?.color)};
    // 旧投稿包没有分块设置，未指定的模块继续使用原主题。
    for(const [key,looks] of Object.entries(blockLooks)){
      const value=input?.[key],color=colorSetting(value?.color);
      const look=value?.look==='plain'||looks.includes(value?.look)?value.look:'theme';
      if(look!=='theme'||color!=='theme')result[key]={look,color};
    }
    return result;
  }
  // 微信规范 4.1.2、4.3.3：文字下的 CSS 渐变会在深色模式下被合并为纯色。
  // 只绘制可重复的小底图，文字仍可编辑。反复试色时限制缓存数量。
  const paperTiles=new Map();
  function paperTexture(pattern,ink,base,shade){
    const key=pattern+ink;
    if(paperTiles.has(key))return paperTiles.get(key);
    const [w,h,size]={
      grid:[20,20],squares:[11,11],dots:[14,14],diagonal:[17,17],cross:[20,20],
      ruled:[1,28,'100% 28px'],notebook:[1,31,'100% 31px'],margin:[7,1,'7px 100%'],
      wash:[1,128,'100% 100%'],edges:[1,128,'100% 100%']
    }[pattern];
    const tile=document.createElement('canvas');
    tile.width=2*w;tile.height=2*h;
    const ctx=tile.getContext?.('2d');
    if(!ctx)return {};
    ctx.scale(2,2);
    ctx.fillStyle=base;ctx.fillRect(0,0,w,h);
    ctx.fillStyle=shade(.23);
    if(pattern==='grid'||pattern==='squares'||pattern==='ruled'){
      ctx.fillRect(0,0,w,1);
      if(pattern!=='ruled')ctx.fillRect(0,0,1,h);
    }else if(pattern==='margin')ctx.fillRect(5,0,2,1);
    else if(pattern==='notebook'){
      ctx.fillStyle=shade(.12);ctx.fillRect(0,26,1,1);
      ctx.fillStyle=shade(.16);ctx.fillRect(0,30,1,1);
    }else if(pattern==='dots'){
      ctx.beginPath();ctx.arc(2,2,1.3,0,2*Math.PI);ctx.fill();
    }else if(pattern==='diagonal'||pattern==='cross'){
      ctx.strokeStyle=shade(pattern==='cross'?.075:.09);
      // 45 度线沿法线偏移半个像素，端点越过图块边缘以免平铺断线。
      ctx.translate(0,Math.SQRT1_2);
      for(const offset of [0,w]){
        ctx.beginPath();ctx.moveTo(-1,offset+1);ctx.lineTo(w+1,offset-w-1);ctx.stroke();
        if(pattern==='cross'){
          ctx.beginPath();ctx.moveTo(-1,-offset-1);ctx.lineTo(w+1,w-offset+1);ctx.stroke();
        }
      }
    }else{
      const ramp=ctx.createLinearGradient(0,0,0,h);
      if(pattern==='edges'){
        ramp.addColorStop(0,shade(.11));ramp.addColorStop(.18,'white');
        ramp.addColorStop(.82,'white');ramp.addColorStop(1,shade(.11));
      }else{ramp.addColorStop(0,shade(.13));ramp.addColorStop(1,'white');}
      ctx.fillStyle=ramp;ctx.fillRect(0,0,w,h);
    }
    const texture={backgroundImage:backgroundUrl(tile.toDataURL('image/png')),backgroundSize:size||w+'px '+h+'px'};
    if(paperTiles.size>=64)paperTiles.delete(paperTiles.keys().next().value);
    paperTiles.set(key,texture);
    return texture;
  }
  function paperPaint(styles,theme=defaultTheme) {
    const paper=normalizeHeadingStyles(styles).paper;
    const preset=Object.hasOwn(themes,theme)?themes[theme]:themes[defaultTheme];
    const pattern=paper.pattern==='theme'?(preset.paperPattern||'plain'):paper.pattern;
    const paint={backgroundColor:'#ffffff',backgroundImage:'none',backgroundSize:'auto',backgroundRepeat:'repeat'};
    if(pattern==='plain')return paint;
    const ink=paper.color==='theme'?preset.accent:paper.color;
    const channel=i=>parseInt(ink.slice(i,i+2),16);
    const shade=amount=>'rgb('+[1,3,5].map(i=>Math.round(255+(channel(i)-255)*amount)).join(',')+')';
    paint.backgroundColor=shade(pattern==='tint'?.10:.035);
    if(pattern==='tint')return paint;
    if(pattern==='margin')paint.backgroundRepeat='no-repeat';
    return Object.assign(paint,paperTexture(pattern,ink,paint.backgroundColor,shade));
  }
  const blockTags = new Set('address article aside blockquote dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section table ul'.split(' '));
  const contentTags = new Set('a abbr article b blockquote br caption code col colgroup dd del div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i img kbd li mark ol p pre s section small span strong sub sup table tbody td tfoot th thead tr u ul'.split(' '));
  const inkTags = new Set('a b del em i mark s strong sub sup u'.split(' '));
  function looksLikeHtml(value) {
    let start=value.trimStart();
    while(start.startsWith('<!--')){
      const end=start.indexOf('-->',4);if(end<0)return false;
      start=start.slice(end+3).trimStart();
    }
    if(/^<!doctype\s+html\b/i.test(start))return true;
    const tag=/^<([a-z][a-z0-9-]*)(?=[\s/>])/i.exec(start)?.[1].toLowerCase();
    return contentTags.has(tag)||blockTags.has(tag)||['html','body','font','svg','math'].includes(tag);
  }
  const omit = new Set('applet audio base button canvas embed fieldset form frame frameset head iframe input link meta noscript object option picture-script script select source style template textarea title track video'.split(' '));
  const rasterPrefix = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;
  // Preserve local references for the editor only. The visible warning and
  // clipboard contain neither a live image request nor the author's file path.
  const pendingLocalImages=new WeakMap();
  const localImageRef=src=>src && !/^(?:[a-z][a-z\d+.-]*:|[\\/#?])|[\u0000-\u001f\u007f]/i.test(src);
  const https = (value) => {
    try { const url=new URL(value); return url.protocol==='https:'&&!url.username&&!url.password ? url.href : ''; }
    catch { return ''; }
  };
  function articleLink(raw) {
    if(!raw || /[\u0000-\u001f\u007f]/.test(raw))return '';
    try{
      const u=new URL(raw);
      if(u.protocol==='mailto:')return u.href;
      if(/^https?:$/.test(u.protocol) && !u.username && !u.password)return u.href;
    }catch{}
    return '';
  }
  function wechatImageUrl(raw) {
    if(typeof raw!=='string'||!/^(?:https?:)?\/\//i.test(raw))return '';
    try{
      const url=new URL(raw,'https://localhost');
      if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.port||!/^(?:mmbiz(?:\d*\.(?:qpic|qlogo)|-qpic\.qpic)|mmecoa\.qpic)\.cn$/i.test(url.hostname))return '';
      url.protocol='https:';return url.href;
    }catch{return '';}
  }
  const safeImage = (raw, trustedLocal=false) => {
    if (!raw) return '';
    const value=String(raw).trim();
    if (rasterPrefix.test(value)) return value;
    if (trustedLocal && value.startsWith('blob:') && new URL(value).origin===location.origin) return value;
    const normalized=value.replace(/^\/\//,'https://');
    const remote=wechatImageUrl(normalized)||https(normalized);
    if (remote) return remote;
    if(trustedLocal && !value.startsWith('#')) {
      try {
        const parsed=new URL(value,document.baseURI);
        if(/^https?:$/.test(parsed.protocol) && parsed.origin===location.origin && !parsed.username && !parsed.password) return parsed.href;
      } catch {}
    }
    return '';
  };

  const isEscaped=(s,i)=>{let n=0;while(i>n && s[i-n-1]==='\\')n++;return n%2===1;};
  function endAt(s,term,start) {
      for(let i=s.indexOf(term,start);i!==-1;i=s.indexOf(term,i+1)) {
        if (!isEscaped(s,i)) return i;
      }
      return -1;
    }
  function mathAt(src,pos) {
      const delimiter=src.startsWith('\\(',pos) ? ['\\(','\\)',false] : src.startsWith('\\[',pos) ? ['\\[','\\]',true]
        : src.startsWith('$$',pos) ? ['$$','$$',true] : src[pos]==='$' ? ['$','$',false] : null;
      if(!delimiter) return false;
      const [open,close,display]=delimiter,begin=pos+open.length;
      if(open==='$' && /\s/.test(src[begin]||' ')) return false;
      const end=endAt(src,close,begin);
      if(end<0)return false;
      const tex=src.slice(begin,end);
      if(!display && tex.includes('\n'))return false;
      // An unmatched currency sign must not jump across a price, a code span
      // or the opening delimiter of the next real formula.
      if(open==='$' && (!tex || /\s/.test(tex.at(-1)) || /\d/.test(src[end+1]||'') || tex.includes('`')))return false;
      return {tex, display, next:end+close.length};
    }
  // Parse math as a token so Markdown emphasis and escaping do not alter TeX.
  let markdown;
  function parser() {
    if (markdown) return markdown;
    if (!window.markdownit) throw Error('Markdown 排版组件未加载，请刷新后重试。');
    const md=new window.markdownit({html:true,linkify:true,breaks:true,typographer:false});
    // A literal newline after <br> can become a leading space on rich paste.
    // Let the break itself carry the line boundary in both clipboard formats.
    md.renderer.rules.softbreak=md.renderer.rules.hardbreak=()=>'<br>';
    // CommonMark treats the colon in **作者：**汐萌 as a reason to open
    // emphasis instead of closing it. Allow either direction when a double
    // star touches text on both sides. Keep the parser's normal pairing,
    // escaping, code, math and single-star rules.
    md.inline.State=class extends md.inline.State {
      scanDelims(start,canSplitWord) {
        const run=super.scanDelims(start,canSplitWord);
        if(run.length===2 && this.src[start]==='*' && start>0 && start+2<this.posMax &&
            !/\s/.test(this.src[start-1]) && !/\s/.test(this.src[start+2])){
          run.can_open=true;
          run.can_close=true;
        }
        return run;
      }
    };
    // References to a locally imported image may be associated by the caller.
    const originalLink=md.validateLink.bind(md);
    md.validateLink=s=>/^(?:asset|attachment):\/\//i.test(s) || originalLink(s);
    function inline(state,silent) {
      const found=mathAt(state.src,state.pos);
      if(!found)return false;
      if(!silent){const token=state.push('submission_math','',0);token.content=found.tex;token.meta={display:found.display};}
      state.pos=found.next;return true;
    }
    function block(state,line,last,silent) {
      if (state.sCount[line]-state.blkIndent>=4) return false;
      const read=i=>state.src.slice(state.bMarks[i]+state.tShift[i],state.eMarks[i]);
      const first=read(line), env=first.match(/^\\begin\{((?:align|alignat|gather|equation|multline)\*?)\}/);
      const open=first.startsWith('$$')?'$$':first.startsWith('\\[')?'\\[':env?.[0];
      if(!open) return false;
      const close=open==='$$'?'$$':open==='\\['?'\\]':'\\end{'+env[1]+'}';
      let i=line,chunk=env?first:first.slice(open.length);
      const lines=[];
      while(i<last) {
        const k=endAt(chunk,close,env&&i===line ? open.length : 0);
        if(k!==-1) {
          if(chunk.slice(k+close.length).trim()) return false;
          lines.push(chunk.slice(0,k+(env?close.length:0)));
          if(silent) return true;
          const t=state.push('submission_math','',0);t.content=lines.join('\n').trim();t.meta={display:true};t.map=[line,i+1];
          state.line=i+1;return true;
        }
        lines.push(chunk);i++;if(i<last)chunk=read(i);
      }
      return false;
    }
    md.inline.ruler.before('escape','submission_math',inline);
    md.block.ruler.before('fence','submission_math',block,{alt:['paragraph','blockquote','list']});
    md.core.ruler.after('inline','submission_task_list',state=>{
      for(let i=2;i<state.tokens.length;i++){
        const t=state.tokens[i];
        if(t.type!=='inline'||state.tokens[i-1].type!=='paragraph_open'||state.tokens[i-2].type!=='list_item_open')continue;
        const first=t.children?.[0];
        if(first?.type==='text')first.content=first.content.replace(/^\[([ xX])\]\s+/,(_,mark)=>mark===' '?'☐ ':'☑ ');
      }
    });
    md.renderer.rules.submission_math=(tokens,i,_options,env)=>{
      const t=tokens[i],index=env.equations.push({tex:t.content,display:t.meta.display})-1;
      return '<span data-mmif-equation="'+index+'"></span>';
    };
    markdown=md;return md;
  }

  // Validate a source edit in inert templates. Splitting an HTML tag, a link
  // destination or a Markdown block marker can otherwise change the document.
  function linkSelection(mode,raw) {
    if(/[\r\n]/.test(raw)||mode==='html'&&/<[^>]+>/.test(raw))return null;
    const text=raw.trim(),template=document.createElement('template');
    // Read the displayed text once. Editing an HTML entity as literal source
    // would turn e.g. &amp; in a query parameter into &amp;amp; on re-entry.
    template.innerHTML=mode==='markdown'?parser().renderInline(text,{equations:[]}):text;
    const content=template.content,label=content.textContent;
    if(content.querySelector(':not(strong,b,em,i,s,a)'))return null;
    if(content.querySelector('a')&&!articleLink(text))return null;
    return {label,marked:mode==='markdown'&&content.querySelector('strong,em,s')?text:''};
  }
  function canMarkSelection(mode,source,start,end,inner,link=false) {
    const template=text=>{
      const el=document.createElement('template');
      el.innerHTML=mode==='markdown'?parser().render(text,{equations:[]}):text;
      return el.content;
    };
    const left=source.slice(0,start),right=source.slice(end);
    const probe='data-mmif-ink-probe';
    const marked=template(left+'<span '+probe+'>'+inner+'<i '+probe+'></i></span>'+right);
    const span=marked.querySelector('span['+probe+']'),tail=marked.querySelector('i['+probe+']');
    if(!span || span.lastChild!==tail || marked.querySelectorAll('['+probe+']').length!==2)return false;
    tail.remove();
    // Markdown linkification can create an anchor *inside* the probe for a
    // bare address. Only an existing parent link would nest the new link.
    if(link&&span.closest('a'))return false;
    if(!span.textContent.trim() || span.closest('pre,code,svg,math,script,style,textarea,title') ||
       span.querySelector('p,div,section,article,h1,h2,h3,h4,h5,h6,ol,ul,li,table,tr,td,th,pre,figure,blockquote,[data-mmif-equation]'))return false;
    if(mode==='html'){
      const before=span.previousSibling?.nodeType===3?span.previousSibling.textContent:'';
      const after=span.nextSibling?.nodeType===3?span.nextSibling.textContent:'';
      const text=before+span.textContent+after, stop=before.length+span.textContent.length;
      const delimiters=/\$|\\[([]/g;
      for(let m;(m=delimiters.exec(text)) && m.index<stop;){
        const eq=mathAt(text,m.index);
        if(eq){if(eq.next>before.length)return false;delimiters.lastIndex=eq.next;}
      }
    }
    const parent=span.parentNode;
    while(span.firstChild)parent.insertBefore(span.firstChild,span);
    span.remove();marked.normalize();
    const original=template(left+inner+right);original.normalize();
    return marked.isEqualNode(original);
  }

  // Use markdown-it's block ranges before HTML sanitization. Rendering the
  // complete document into one template preserves HTML spanning several tokens.
  function markdownSource(template,source,equations) {
    const md=parser(), env={equations}, tokens=md.parse(source,env);
    const prefix='mmif-'+Math.random().toString(36).slice(2)+':', blocks=[], output=[];
    // Raw HTML may be a long source line or hundreds of lines for one table.
    // Preserve its natural layout when such a block is embedded in Markdown.
    const align=!tokens.some(t=>t.type==='html_block' && !t.content.trimStart().startsWith('<!--')) &&
      !/data:image\/[^,\s]+;base64,[A-Za-z0-9+/=]{512}/i.test(source);
    for(let i=0;i<tokens.length;){
      const token=tokens[i];let end=i+1;
      if(token.nesting===1){
        while(end<tokens.length && !(tokens[end].nesting===-1 && tokens[end].level===token.level))end++;
        if(end<tokens.length)end++;
      }
      const html=md.renderer.render(tokens.slice(i,end),md.options,env);
      if(token.map){
        const id=blocks.push({start:token.map[0],end:token.map[1],align,html:token.type==='html_block',
          heading:token.type==='heading_open'?tokens[i+1]:undefined})-1;
        output.push('<!--'+prefix+id+'-->',html,'<!--'+prefix+'end-->');
      }else output.push(html);
      i=end;
    }
    template.innerHTML=output.join('');
    const ranges=new Map();let active;
    function marker(comment){
      if(!comment.data.startsWith(prefix))return;
      const id=comment.data.slice(prefix.length);
      active=id==='end'?undefined:blocks[Number(id)];
    }
    for(const node of template.content.childNodes){
      if(node.nodeType===8){marker(node);continue;}
      let first=active,last=active;
      if(node.nodeType===1){
        const comments=document.createTreeWalker(node,NodeFilter.SHOW_COMMENT);
        for(let c=comments.nextNode();c;c=comments.nextNode()){
          marker(c);if(active){first??=active;last=active;}
        }
      }
      if(first)ranges.set(node,{...first,end:last.end});
    }
    return ranges;
  }
  let mathStartup;
  function getMath() {
    if(mathStartup)return mathStartup;
    mathStartup=new Promise((res,rej)=>{
      window.MathJax={
        loader:{paths:{mathjax:vendor.href.replace(/\/$/,'')},load:['input/mml']},
        startup:{typeset:false},options:{enableMenu:false},
        tex:{packages:['base','ams','boldsymbol','braket','cancel','cases','color','extpfeil','genfrac','mathtools','mhchem','newcommand','noerrors','textmacros','upgreek','unicode'],
          maxBuffer:20*1024,maxMacros:1800,tags:'none',formatError:(_jax,err)=>{throw Error(err.message);}},
        svg:{fontCache:'none',internalSpeechTitles:false}
      };
      const script=document.createElement('script');script.src=new URL('tex-svg-full.js',vendor).href;
      let settled=false;
      const timer=setTimeout(()=>reject(new Error('公式组件加载超时')),20000);
      const reject=err=>{
        if(settled)return;
        settled=true;clearTimeout(timer);script.remove();mathStartup=null;
        const failure=new Error(err?.message||'公式组件未就绪');
        failure.name='MathStartupError';rej(failure);
      };
      script.onerror=()=>reject(new Error('公式组件未加载'));
      script.onload=()=>{
        const math=window.MathJax;
        if(!math?.startup?.promise)return reject(Error('公式组件未就绪'));
        math.startup.promise.then(()=>{
          if(settled)return;
          if(typeof math.tex2svgPromise!=='function'||typeof math.mathml2svgPromise!=='function')return reject(Error('公式组件未就绪'));
          settled=true;clearTimeout(timer);res(math);
        },reject);
      };
      document.head.append(script);
    });
    return mathStartup;
  }
  const SVGNS='http://www.w3.org/2000/svg';
  const primitives=new Set('svg g path defs use rect circle ellipse line polyline polygon text tspan title desc clippath lineargradient radialgradient stop mask'.split(' '));
  const svgAttrs=new Set('viewBox preserveAspectRatio d transform x y x1 y1 x2 y2 cx cy r rx ry width height points fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray fill-rule clip-path clip-rule opacity fill-opacity stroke-opacity id href offset stop-color stop-opacity font-size font-family font-style font-weight text-anchor dominant-baseline gradientUnits gradientTransform mask'.split(' '));
  const localPaint=/^url\(#[\w:.-]+\)$/;
  const literalPaint=/^(?:#[a-f\d]{3,8}|[a-z][a-z-]*|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([\d.,% +/\-a-z]+\))$/i;
  function countGraphicNode(depth,budget){
    if(depth>120 || ++budget.nodes>90000)throw Error('图形或公式结构过大，请简化后再导入。');
  }
  function safeSvg(node,depth=0,budget={nodes:0}) {
    countGraphicNode(depth,budget);
    const name=node.localName.toLowerCase();
    if(!primitives.has(name))return null;
    const dest=document.createElementNS(SVGNS,node.localName);
    for(const attr of node.attributes){
      const key=attr.localName,val=attr.value.trim();
      if(!svgAttrs.has(key)) continue;
      if(key==='href' && !/^#[\w:.-]+$/.test(val))continue;
      if(/^(?:fill|stroke|stop-color)$/.test(key) && !literalPaint.test(val) && !localPaint.test(val))continue;
      if(/^(?:clip-path|mask)$/.test(key) && val!=='none' && !localPaint.test(val))continue;
      if(/url\s*\(/i.test(val) && !localPaint.test(val))continue;
      if(/(?:[a-z]+:|[\u0000-\u001f<>])/i.test(val) && key!=='id')continue;
      dest.setAttribute(key,val);
    }
    for(const c of node.childNodes){
      if(c.nodeType===3 && ['text','tspan','title','desc'].includes(name))dest.append(c.cloneNode());
      else if(c.nodeType===1){const child=safeSvg(c,depth+1,budget);if(child)dest.append(child);}
    }
    return dest;
  }
  const mathmlTags=new Set('math mrow mi mn mo mtext mspace ms mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mlabeledtr mtd maligngroup malignmark semantics'.split(' '));
  function safeMathml(src,depth=0,budget={nodes:0}) {
    countGraphicNode(depth,budget);
    if(!mathmlTags.has(src.localName))return '';
    const dst=document.createElementNS('http://www.w3.org/1998/Math/MathML',src.localName);
    for(const a of src.attributes){
      if(/^(?:display|displaystyle|mathvariant|stretchy|fence|separator|accent|accentunder|linethickness|columnalign|rowalign|columnspan|rowspan|notation|scriptlevel|lspace|rspace|largeop|movablelimits)$/.test(a.name))
        dst.setAttribute(a.name,a.value.slice(0,100));
    }
    for(const c of src.childNodes){
      if(c.nodeType===3)dst.append(c.cloneNode());
      else if(c.nodeType===1){const child=safeMathml(c,depth+1,budget);if(child)dst.append(child);}
    }
    return dst;
  }

  function vectorSize(svg) {
    const vb=(svg.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number);
    const intrinsic=(key,index)=>{
      const raw=svg.getAttribute(key)||'',v=parseFloat(raw);
      if(v>0&&/^[\d.]+(?:ex|em|px)?$/.test(raw))return v*(raw.endsWith('ex')?8.3:raw.endsWith('em')?17:1);
      if(key==='width'&&raw==='100%'&&svg.style.minWidth.endsWith('ex'))return Math.max(280,parseFloat(svg.style.minWidth)*8.3+20);
      return vb[index]>0?vb[index]/1000*17:0;
    };
    const w=intrinsic('width',2),h=intrinsic('height',3);
    if(!(w>0 && h>0 && Number.isFinite(w+h)))throw Error('公式或矢量图缺少有效尺寸');
    const width=Math.max(1,Math.ceil(w)),height=Math.max(1,Math.ceil(h));
    const align=svg.style.verticalAlign,offset=parseFloat(align)||0;
    const baseline=Math.max(-height,Math.min(0,offset*(align.endsWith('ex')?8.3:align.endsWith('em')?17:1)));
    return {width,height,baseline};
  }
  async function pixels(svg,ink='#1e2634') {
    const copy=svg.cloneNode(true),{width,height,baseline}=vectorSize(svg);
    copy.setAttribute('width',String(width));copy.setAttribute('height',String(height));
    copy.setAttribute('color',ink);copy.removeAttribute('style');
    const scale=Math.min(3,6144/width,6144/height,Math.sqrt(8e6/(width*height)));
    const c=document.createElement('canvas');c.width=Math.min(6144,Math.max(1,Math.ceil(width*scale)));
    c.height=Math.min(6144,Math.floor(8e6/c.width),Math.max(1,Math.ceil(height*scale)));
    // Cap the source viewport before decode, too. Keep vector coordinates
    // intact when an imported drawing did not declare a viewBox of its own.
    if(scale<1){
      if(!copy.hasAttribute('viewBox'))copy.setAttribute('viewBox','0 0 '+width+' '+height);
      copy.setAttribute('width',String(c.width));copy.setAttribute('height',String(c.height));
    }
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}));
    try{
      const image=new Image();image.src=url;await image.decode();
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0,c.width,c.height);
      return {src:c.toDataURL('image/png'),width,height,baseline,pixelWidth:c.width};
    } finally{URL.revokeObjectURL(url);c.width=c.height=1;}
  }
  const memo=new Map();
  const memoLimit=5_000_000;
  let memoSize=0,mathQueue=Promise.resolve();
  // The default example has a few fixed expressions. Their SVGs were produced
  // by this same renderer; handwritten TeX and MathML still go through MathJax.
  let exampleFormulas;
  function exampleFormula(id) {
    if (!exampleFormulas) {
      exampleFormulas=new Map();
      const data=document.querySelector?.('#submission-studio > script#sub-example-formulas[type="application/json"]');
      if (data) {
        try {
          for (const [tex,display,svg] of JSON.parse(data.textContent))
            exampleFormulas.set('tex\0'+display+'\0'+tex,svg);
        } catch { exampleFormulas.clear(); }
      }
    }
    return exampleFormulas.get(id);
  }
  function formula(key,display,kind,loadMath) {
    const id=kind+'\0'+display+'\0'+key;
    const example=exampleFormula(id);
    if(example)return Promise.resolve(example);
    if(memo.has(id))return memo.get(id);
    const job=mathQueue.then(async()=>{
      if(key.length>20000)throw Error('单个公式过长');
      const mj=await loadMath();
      const options={display,em:17,ex:8.3,containerWidth:560};
      if(kind==='tex')mj.texReset();
      const component=kind==='mml'?await mj.mathml2svgPromise(key,options):await mj.tex2svgPromise(key,options);
      const svg=component.querySelector('svg');
      if(!svg || svg.querySelector('[data-mml-node="merror"]'))throw Error('无法解析公式');
      const {width,height,baseline}=vectorSize(svg);
      const clean=safeSvg(svg);
      // The portal's icon stylesheet sizes all SVGs. MathJax's inner canvases
      // for numbered equations need their full viewport for both text and label.
      for(const inner of clean.querySelectorAll('svg')){
        inner.style.width=inner.getAttribute('width')||'100%';
        inner.style.height=inner.getAttribute('height')||'100%';
      }
      // Numbered equations use a responsive outer SVG without a viewBox. Give
      // that canvas its own coordinate system so the equation scales as a unit.
      if(!clean.hasAttribute('viewBox'))clean.setAttribute('viewBox','0 0 '+width+' '+height);
      clean.setAttribute('width',width);clean.setAttribute('height',height);
      clean.setAttribute('role','img');clean.setAttribute('stroke','currentColor');clean.setAttribute('fill','currentColor');
      clean.style.cssText='display:inline-block;width:'+(width/16)+'em;max-width:100%;height:auto;vertical-align:'+baseline+'px;overflow:visible;';
      return new XMLSerializer().serializeToString(clean);
    });
    mathQueue=job.catch(()=>{});
    const entry=job.then(value=>{
      entry.weight=value.length;memoSize+=entry.weight;
      while(memoSize>memoLimit && memo.size){
        const oldest=memo.keys().next().value,old=memo.get(oldest);
        if(!old.weight)break;
        memoSize-=old.weight;memo.delete(oldest);
      }
      return value;
    },err=>{memo.delete(id);throw err;});
    memo.set(id,entry);return entry;
  }

  const baseFont='-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  const headingSizes=[0,25,21,18,17,16,15];
  function headingPreset(theme,level){
    if(theme.headings?.[level])return theme.headings[level];
    if(level===1)return {style:theme.titleStyle,align:theme.titleAlign};
    if(level===2)return {style:theme.sectionStyle,align:theme.sectionAlign,numbering:theme.sectionNumber};
    if(level===3)return {style:theme.subStyle};
    return {};
  }
  function themeDefaults(themeId=defaultTheme) {
    const t=Object.hasOwn(themes,themeId)?themes[themeId]:themes[defaultTheme];
    const heading=level=>{
      const preset=headingPreset(t,level);
      return {font:t.heading===typefaces.optima?'optima':t.heading.endsWith(',serif')?'serif':'sans',
        size:preset.size||headingSizes[level],color:preset.color||t.accent,
        align:preset.align||'left',numbering:preset.numbering||'none',
        style:preset.style||(level===1?'underline':level===2?(t.motif||'sidebar'):'plain')};
    };
    const para=t.blocks?.p||'';
    return {h1:heading(1),h2:heading(2),h3:heading(3),body:{
      font:t.bodyFace||'sans',size:16,color:t.ink,align:'justify',tracking:para.match(/letter-spacing:([\d.]+px)/)?.[1]||'0',
      leading:para.match(/line-height:([\d.]+)/)?.[1]||'1.85',
      gap:para.match(/margin:\d+(?:px)? 0 (\d+)px/)?.[1]||(para.startsWith('margin:0;')?'0':'15'),indent:t.paragraphIndent?.replace('em','')||'0'
    },
      paper:{pattern:t.paperPattern||'plain',color:t.accent},
      ...Object.fromEntries(Object.keys(blockLooks).map(key=>[key,{look:t.modules?.[key]||'plain',color:t.accent}]))};
  }
  function chineseNumber(value,shortTen=true) {
    const digits='零一二三四五六七八九';
    if(value<10)return digits[value];
    for(const [scale,unit] of [[10000,'万'],[1000,'千'],[100,'百'],[10,'十']]){
      if(value<scale)continue;
      const n=Math.floor(value/scale),remainder=value%scale;
      const leading=shortTen && scale===10 && n===1?'':chineseNumber(n,shortTen);
      return leading+unit+(remainder?(remainder<scale/10?'零':'')+chineseNumber(remainder,false):'');
    }
  }
  const alreadyNumbered=/^\s*(?:第[零〇一二三四五六七八九十百千万\d]+[章篇回节]|[（(][零〇一二三四五六七八九十百千万\d]+[)）]|[零〇一二三四五六七八九十百千万]+[、．.]|\d+(?:[、)）．]|\.\s)|\d+(?:\.\d+)+(?:\s|[、:：]))/;
  function takeHeadingNumber(label,style,numbers,count) {
    if(numbers!=='padded' && numbers!=='outline' && style!=='fade')return '';
    // 按完整标题识别序号，避免把 2.5D、3.5倍等术语截成编号。
    const text=label.textContent;
    let prefix=text.match(/^\s*(?:\d+(?:\.\d+)+(?=\s|[、:：]|$)|\d+、|\d+[.．](?!\d))\s*/)?.[0];
    if(!prefix && numbers==='padded'){
      const pad=text.match(/^\s*(\d{2,})(\s+)/);
      // 导出的两位序号带不换行空格。普通的“50 个样本”仍属于标题。
      if(pad && (pad[1].startsWith('0') || Number(pad[1])===count || pad[2].includes('\u00a0')))prefix=pad[0];
    }
    if(!prefix)return '';
    // 编号和分隔空格可能横跨加粗、字色等节点，只移除对应文字。
    const walker=document.createTreeWalker(label,NodeFilter.SHOW_TEXT);
    const parts=[];
    let left=prefix.length;
    while(left>0){
      const node=walker.nextNode();
      if(!node || node.parentElement.closest('a,code,kbd,[data-formula],[data-mathml]'))return '';
      parts.push(node);
      left-=node.length;
    }
    left=prefix.length;
    for(const node of parts){
      const size=Math.min(node.length,left);
      node.deleteData(0,size);
      left-=size;
      let empty=node;
      while(empty!==label && !empty.textContent && !empty.firstChild){
        const parent=empty.parentNode;
        empty.remove();empty=parent;
      }
    }
    return prefix;
  }
  function styleHeadings(article,theme,settings) {
    const counts=[0,0,0,0];
    for(const h of article.querySelectorAll('h1,h2,h3,h4')){
      const level=Number(h.tagName[1]), own=settings['h'+level], preset=headingPreset(theme,level);
      const style=own.style==='theme'?preset.style:own.style;
      const accent=own.color==='theme'?(preset.color||theme.accent):own.color;
      const align=own.align==='theme'?preset.align:own.align;
      const numbers=own.numbering==='theme'?preset.numbering:own.numbering;
      const isTitle=Boolean(h.closest('[data-submission-meta]'));
      if(!isTitle){counts[level-1]++;counts.fill(0,level);}
      if(style){
        h.style.border='0';h.style.padding='0';h.style.backgroundColor='transparent';
        if(style==='underline'){h.style.borderBottom='2px solid '+accent;h.style.paddingBottom='6px';}
        if(style==='sidebar'){
          h.style.borderLeft=preset.border||'4px solid '+accent;
          h.style.paddingLeft=preset.inset||'12px';
        }
        if(style==='band'){h.style.backgroundColor=theme.pale;h.style.padding='6px 12px';}
        if(style==='frame'){h.style.border='1px solid '+accent;h.style.padding='7px 12px';}
        if(style==='rules'){h.style.borderTop='1px solid '+accent;h.style.borderBottom='1px solid '+accent;h.style.padding='7px 0';}
        if(style==='corner'){h.style.borderLeft='4px solid '+accent;h.style.borderBottom='1px solid '+accent;h.style.padding='4px 10px';}
        if(style==='index'){h.style.borderBottom='1px solid '+theme.line;h.style.paddingBottom='8px';}
        if(style==='rail'){h.style.borderLeft='5px solid '+accent;h.style.backgroundColor=theme.pale;h.style.padding='6px 12px';h.style.borderRadius='0 9px 9px 0';}
        if(style==='cap'){h.style.borderTop='3px solid '+accent;h.style.backgroundColor=theme.pale;h.style.padding='7px 12px';}
        if(style==='bookend'){h.style.borderLeft=h.style.borderRight='4px solid '+accent;h.style.padding='2px 12px';}
        if(style==='docket'){h.style.border='1px dashed '+accent;h.style.borderRadius='9px';h.style.padding='7px 12px';}
        if(style==='step'){h.style.borderLeft='8px solid '+theme.line;h.style.borderBottom='3px solid '+accent;h.style.padding='4px 10px';}
        if(style==='folio'){h.style.borderTop='4px double '+accent;h.style.paddingTop='9px';h.style.letterSpacing='.05em';}
        if(style==='foot'){h.style.backgroundColor=theme.pale;h.style.borderBottom='3px solid '+accent;h.style.padding='6px 10px';}
        if(style==='margin'){h.style.borderLeft='6px double '+accent;h.style.paddingLeft='11px';}
        if(style==='stitch'){h.style.borderBottom='2px dashed '+accent;h.style.paddingBottom='6px';}
        if(style==='reverse'){h.style.backgroundColor=accent;h.style.padding='7px 13px';h.style.borderRadius='6px';}
      }
      if(align)h.style.textAlign=align;
      applyType(h,own);
      if(style==='reverse'){
        h.style.color=contrastInk(accent);
        // 反色标题里，主题的加粗色和链接色可能恰好等于底色。保留手工标色与高亮。
        for(const child of h.querySelectorAll('strong,b,a')){
          if(child.hasAttribute('data-source-ink') || child.style.backgroundColor && child.style.backgroundColor!=='transparent')continue;
          child.style.color='inherit';
        }
      }
      if(own.size!=='theme'||own.color!=='theme'||own.font!=='theme')inheritType(h,own,false);
      let label=h;
      if(['badge','stamp','marker','capsule','fade'].includes(style)){
        label=document.createElement('span');label.dataset.headingBadge='';
        label.style.cssText='display:inline-block;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;padding:3px 10px;color:'+accent+';';
        if(style==='fade'){
          // 编号在文档中仍位于标题前，视觉上靠右，目录和纯文本保持阅读顺序。
          Object.assign(h.style,{display:'flex',flexDirection:'row-reverse',alignItems:'center',gap:'11px'});
          Object.assign(label.style,{flex:'1 1 0%',minWidth:'0',padding:'1px 6px 1px 11px',
            borderLeft:'5px solid '+accent,backgroundImage:'linear-gradient(90deg,#e1efff,rgba(225,239,255,0))'});
        }
        if(style==='badge')Object.assign(label.style,{borderRadius:'5px',background:theme.pale,border:'1px solid '+theme.line});
        if(style==='stamp')Object.assign(label.style,{border:'3px double '+accent,padding:'2px 10px',letterSpacing:'.04em'});
        if(style==='marker')Object.assign(label.style,{borderBottom:'5px solid '+theme.line,padding:'0 2px'});
        if(style==='capsule')Object.assign(label.style,{border:'1px solid '+accent,borderRadius:'1.4em',background:theme.pale,padding:'4px 16px'});
        while(h.firstChild)label.append(h.firstChild);
        h.append(label);
      }
      // 手写序号保留在源稿中。自动序号在切换格式时由模板重新计算。
      const useNumber=!isTitle && ['decimal','chinese','padded','outline'].includes(numbers);
      const quantity=useNumber && /^\s*\d+[.．]\d+\s*(?:倍|[%％])/.test(label.textContent);
      const manual=useNumber && !quantity && takeHeadingNumber(label,style,numbers,counts[level-1]);
      if(useNumber && (quantity || manual || !alreadyNumbered.test(label.textContent))){
        const number=document.createElement('span');
        const count=counts[level-1];
        if(manual){
          number.dataset.headingBadge='';
          number.textContent=manual;
          const parts=manual.match(/\d+/g);
          counts[level-1]=Number(numbers==='outline'?parts.at(-1):parts[0]);
        }else{
          number.dataset.headingNumber='';
          if(numbers==='outline')number.textContent=(counts[1]?counts[1]+'.'+count:count+'.')+' ';
          else number.textContent=numbers==='decimal'?count+'.\u00a0':numbers==='padded'?String(count).padStart(2,'0')+'\u00a0':chineseNumber(count)+'、';
        }
        if(style==='index'){
          const fg=contrastInk(accent);
          // 富文本粘贴可能把编号末尾的不换行空格改成普通空格，保留这段宽度。
          number.style.cssText='display:inline-block;white-space:pre-wrap;font-size:0.83em;line-height:1.45;text-align:center;padding:2px 4px 2px 8px;margin-right:9px;border-radius:6px;background:'+accent+';color:'+fg+';';
        }
        if(style==='fade'){
          if(!manual)number.textContent=number.textContent.trimEnd()+' ';
          number.style.cssText='flex:none;max-width:48%;font-style:italic;font-weight:600;letter-spacing:1px;';
          h.prepend(number);
        }else{
          if(numbers==='outline'){
            number.style.cssText='display:inline-block;line-height:1.25;font-weight:700;margin-right:7px;border-bottom:3px solid '+theme.line+';';
          }
          label.prepend(number);
        }
      }
      if(!h.hasAttribute('data-heading-layout'))h.dataset.headingLayout='';
    }
  }
  function applyType(node,settings) {
    if(settings.font!=='theme'){node.style.fontFamily=typefaces[settings.font];node.dataset.submissionFont='';}
    if(settings.size!=='theme')node.style.fontSize=settings.size+'px';
    if(settings.color!=='theme')node.style.color=settings.color;
  }
  function inheritType(root,settings,body) {
    for(const node of root.querySelectorAll('section[style],div[style],p[style],li[style],b[style],strong[style],i[style],em[style],u[style],span[style]')){
      if(body && node.hasAttribute('data-submission-auto'))continue;
      if(node.closest('svg,[data-formula],[data-mathml],a,code,pre,kbd,mark') ||
          body && node.closest('h1,h2,h3,h4,h5,h6,figcaption,caption,[data-submission-part="caption"]'))continue;
      if(settings.font!=='theme')node.style.removeProperty('font-family');
      if(settings.size!=='theme')node.style.removeProperty('font-size');
      // A local word-level tint should survive a global change of text color.
      const localInk=node.hasAttribute('data-source-ink') || (node.localName==='span' && node.style.color &&
        !node.matches('[data-heading-number],[data-heading-badge]'));
      if(settings.color!=='theme' && !localInk)node.style.removeProperty('color');
    }
  }
  function paragraphLayout(body,options) {
    if(!Object.keys(paragraphChoices).some(key=>options[key]))return;
    for(const p of body.querySelectorAll('p')){
      // Respect the geometry of imported figures, callouts and equations.
      if(p.closest('pre,blockquote,table,figure,figcaption,li,[data-submission-equation],[data-submission-part="caption"]') ||
        p.querySelector('img,[data-display="block"],[data-submission-equation] [display="true"]') ||
        !p.textContent.trim()) continue;
      const field=fieldPrefix.test(p.textContent);
      if(options.leading)p.style.lineHeight=options.leading;
      if(options.tracking)p.style.letterSpacing=options.tracking+'em';
      const answer=p.dataset.submissionPart==='qa';
      if(!answer && options.gap)p.style.marginBottom=options.gap+'px';
      if(field){p.style.textIndent='0';p.style.textAlign='left';continue;}
      if(options.align)p.style.textAlign=options.align;
      if(!answer && options.indent)p.style.textIndent=options.indent+'em';
    }
  }
  function contrastInk(hex){
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
      .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b>.1791288?'#000000':'#ffffff';
  }

  // 单换行的问答也保留逐行定位。普通段落、论文信息和嵌套换行不拆分。
  const qaLead=/^\s*([问答QA])\s*(?:\d+)?\s*[:：]\s*\S/i;
  const captionLead=/^(图|表|fig(?:ure)?\.?|table)\s*(?:[A-Z]?\d+|[一二三四五六七八九十]+|[IVX]+)(?:[.．–-]\d+)*(?!\s*(?:的|所示|显示|展示|中|表明|给出))(?:[.、:：\s]|$)/i;
  // 只拆开相邻的问答行，前后的普通文字仍按原段落和换行排列。
  function pairedLines(lines){
    const groups=[];
    let start=0;
    for(let i=0;i+1<lines.length;i++){
      if(!/^[问Q]/i.test(qaLead.exec(lines[i])?.[1]||'') || !/^[答A]/i.test(qaLead.exec(lines[i+1])?.[1]||''))continue;
      if(start<i)groups.push([start,i]);
      groups.push([i,i+1],[i+1,i+2]);
      start=i+2;i++;
    }
    if(groups.length && start<lines.length)groups.push([start,lines.length]);
    return groups;
  }
  // Markdown 的单换行会变成 br。原有公式与代码节点原样移入。
  function splitRichLines(body,qa,figures,t){
    for(const p of body.querySelectorAll('p')){
      if(p.closest('blockquote,table,li,figure,pre')||!p.querySelector(':scope > br'))continue;
      const img=p.querySelector('img');
      if(img ? !figures : !qa)continue;
      const begin=Number(p.dataset.sourceStart),end=Number(p.dataset.sourceEnd);
      const lines=[[]];
      for(const node of p.childNodes){
        if(node.nodeName==='BR')lines.push([]);
        else lines[lines.length-1].push(node);
      }
      if(Number.isInteger(begin) && end-begin!==lines.length)continue;
      const text=lines.map(nodes=>nodes.map(n=>n.textContent).join('').trim());
      if(img){
        if(lines.length!==2||text[0]||!lines[0].some(n=>n.contains(img))||
           p.querySelectorAll('img').length!==1||img.closest('[data-formula],[data-tex],[data-wx-emoji]')||
           smallIllustration(img,body)||!/^(图|fig)/i.test(captionLead.exec(text[1])?.[1]||''))continue;
      }
      const groups=img?[[0,1],[1,2]]:pairedLines(text);
      if(!groups.length)continue;
      const fragment=document.createDocumentFragment();
      for(const [i,stop] of groups){
        const part=p.cloneNode(false);
        if(i)part.removeAttribute('id');
        if(img && !i){
          if(t.frameImageParagraphs)decorate(part,'figure',t);
          part.style.textIndent='0';
        }
        if(img && i && t===themes.ximengblue)decorate(part,'figcaption',t);
        if(!img && i && p.hasAttribute('data-submission-auto'))part.dataset.submissionSoft='';
        if(Number.isInteger(begin)){
          part.dataset.sourceStart=String(begin+i);
          part.dataset.sourceEnd=String(begin+stop);
        }
        for(let j=i;j<stop;j++){
          if(j!==i)part.append(document.createElement('br'));
          part.append(...lines[j]);
        }
        fragment.append(part);
      }
      p.replaceWith(fragment);
    }
  }

  // Markdown 表格可能吞掉紧跟其后的题注。带竖线的显式数据行始终保留在表内。
  function separateTableCaptions(body,source,t){
    let lines;
    for(const table of body.querySelectorAll('table[data-source-end]')){
      const row=table.rows[table.rows.length-1],cell=row?.cells[0];
      if(!cell || cell.nodeName!=='TD' || !/^(表|table)/i.test(captionLead.exec(cell.textContent.trim())?.[1]||''))continue;
      const line=Number(table.dataset.sourceEnd)-1;
      lines??=source.split(/\r\n?|\n/);
      if(!lines[line] || lines[line].includes('|') || [...row.cells].slice(1).some(n=>n.textContent.trim()||n.children.length))continue;
      const p=document.createElement('p');
      decorate(p,'p',t);
      p.dataset.submissionAuto='';
      if(t.paragraphIndent)p.style.textIndent=t.paragraphIndent;
      p.dataset.sourceStart=String(line);p.dataset.sourceEnd=table.dataset.sourceEnd;
      table.dataset.sourceEnd=String(line);
      p.append(...cell.childNodes);row.remove();table.after(p);
    }
  }

  // 百分比是相对于父容器的。微信装饰图常见 width:100%，原图或外层只有十几像素。
  function smallIllustration(img,body){
    if(img.dataset.w && Number(img.dataset.w)<96)return true;
    for(let n=img;n&&n!==body;n=n.parentElement){
      for(const dim of [n.style.width,n.style.maxWidth,n.style.height]){
        if(!dim)continue;
        const v=parseFloat(dim);
        if((/px$/.test(dim)&&v<96)||(/(?:r?em)$/.test(dim)&&v<6)||(/%$/.test(dim)&&v<18))return true;
      }
    }
    return false;
  }
  // 分块装饰只写行内样式，正文、图片尺寸、公式及源稿行号保持可追溯。
  // 只处理带表头的简单数据表。公众号常用无表头或合并单元格的表格排版图文。
  function styleDataTables(tables,look,color,pale,line){
    for(const table of tables){
      const first=table.rows[0];
      if(!first || first.cells.length<2 || !first.querySelector('th') ||
          table.querySelector('table,img,[rowspan],[colspan]') || table.parentElement.closest('table'))continue;
      table.style.cssText+=';border:0;border-collapse:collapse;table-layout:fixed;width:100%;color:inherit;background:transparent;';
      const last=table.rows.length-1;
      for(const [i,row] of Array.from(table.rows).entries()){
        for(const [j,cell] of Array.from(row.cells).entries()){
          // 不改 text-align，数字列可继续右对齐。
          const header=i===0;
          Object.assign(cell.style,{padding:look==='compact'?'4px 6px':'8px 9px',color:'inherit',backgroundColor:'transparent',border:'0',overflowWrap:'anywhere'});
          if(look==='plain')continue;
          if(look==='three-lines'){
            if(header){cell.style.borderTop='2px solid '+color;cell.style.borderBottom='1px solid '+color;}
            if(i===last)cell.style.borderBottom='2px solid '+color;
          }else{
            cell.style.borderBottom='1px '+(look==='dash'?'dashed ':'solid ')+line;
            if(header)cell.style.borderBottom='2px solid '+color;
            if(look==='grid')cell.style.border='1px solid '+line;
            if((look==='stripe'&&i%2) || (look==='first'&&j===0) || (look==='compact'&&header))cell.style.backgroundColor=pale;
            if(look==='first'&&j===0)cell.style.fontWeight='700';
            if(look==='header'&&header){cell.style.backgroundColor=color;cell.style.color=contrastInk(color);}
          }
        }
      }
    }
  }
  // 题注只关联紧邻的图表，正文里“图 1 显示……”等引用不参与排版或分页。
  function captionTarget(p){
    if(p.nodeName!=='P')return p.parentElement;
    const tag=captionLead.exec(p.textContent.trim());
    if(!tag)return null;
    const prev=p.previousElementSibling,next=p.nextElementSibling;
    if(/^(表|table)/i.test(tag[1])){
      if(next?.matches('table'))return next;
      return prev?.matches('table')?prev:null;
    }
    if(prev?.matches('figure,img'))return prev;
    if(prev?.matches('p') && (prev.querySelector(':scope > [data-missing-image]:only-child') ||
      (!prev.textContent.trim() && prev.querySelector('img:not([data-tex])'))))return prev;
    return null;
  }

  // 只约束题注与对应的表头或末行，不把整张长表锁在同一页。
  function pairForPrint(body){
    // 短代码尽量同页。长代码允许从本页开始跨页，避免留下大块空白。
    for(const pre of body.querySelectorAll('pre')){
      const code=pre.textContent.trim();
      if(code.length<=600 && code.split('\n').length+pre.querySelectorAll('br').length<=12)pre.dataset.keepBlock='';
    }
    const captions=[];
    for(const p of body.querySelectorAll('p,figcaption,caption')){
      if(p.closest('blockquote,li,pre,td,th') || p.querySelector('img,br,[display="true"],[data-display="block"]'))continue;
      const next=p.nextElementSibling;
      const target=captionTarget(p);
      if(target){
        captions.push(p);
        if(p.nodeName==='P')(target===next?p:target).dataset.keepNext='';
      }else if(next?.matches('p') && /^[问Q]/i.test(qaLead.exec(p.textContent)?.[1]||'') &&
        /^[答A]/i.test(qaLead.exec(next.textContent)?.[1]||'')){
        p.dataset.keepNext='';
      }
    }
    return captions;
  }
  function styleCaptions(captions,ink,look,color,pale){
    const variants={
      center:'text-align:center;color:'+color,
      left:'text-align:left;color:'+color,
      right:'text-align:right;color:'+color,
      'caption-rule':'border-top:1px solid '+color+';padding-top:6px',
      ticket:'text-align:left;border-left:3px solid '+color+';padding-left:8px',
      backdrop:'background:'+pale+';color:'+ink+';border-radius:4px;padding:5px 9px',
      bracket:'border-left:2px solid '+color+';border-right:2px solid '+color+';padding:0 6px',
      serif:'font-family:'+typefaces.serif+';font-size:15px;color:'+color
    };
    for(const p of captions){
      p.dataset.submissionPart='caption';
      p.style.cssText+=';margin:7px 0 14px;font-size:14px;color:inherit;text-indent:0;line-height:1.65;text-align:center;'+variants[look];
      if(look==='serif')p.dataset.submissionFont='';
      // 深色画框内部的说明单独铺白底，保持图注和边框颜色可读。
      if(p.closest('figure')&&look!=='backdrop'){p.style.backgroundColor='#fff';p.style.color=color;}
    }
  }
  function styleCode(blocks,ink,look,color,pale,line){
    const variants={
      plain:'padding:0;border-radius:0;color:inherit',
      night:'background:#192338;color:#eaf2fa;border-left:4px solid '+color+';border-radius:8px',
      paper:'background:#fff;border:1px solid '+line,
      stripe:'border-left:4px solid '+color+';background:'+pale,
      soft:'background:'+pale+';border-radius:14px',
      shell:'background:#17342f;color:#e2f5ea;border-top:3px solid '+color+';border-radius:5px',
      top:'background:'+pale+';border-top:4px solid '+color,
      dashed:'background:white;border:1px dashed '+color+';border-radius:4px',
      lines:'border-top:1px solid '+color+';border-bottom:1px solid '+color
    };
    for(const pre of blocks){
      if(pre.closest('table,figure,[data-formula]')||pre.querySelector('img'))continue;
      // 浅色代码块同时声明前景和底色，避免微信夜间模式只调整继承的字色。
      pre.style.cssText+=';border:0;padding:12px 14px;max-width:100%;box-sizing:border-box;white-space:pre-wrap;overflow-wrap:anywhere;text-indent:0;color:'+(look==='lines'?'inherit':ink)+';background:transparent;'+variants[look];
      for(const code of pre.querySelectorAll('code')){
        Object.assign(code.style,{color:'inherit',backgroundColor:'transparent',padding:'0',fontFamily:typefaces.mono});
        code.dataset.submissionFont='';
      }
    }
  }
  function styleEmphasis(labels,look,color,pale,line,mode){
    const variants={
      accent:'color:'+color,
      wash:'background:'+pale,
      pencil:'border-bottom:1px solid '+color,
      mark:'background:linear-gradient(transparent 60%,'+line+' 60%)',
      double:'border-bottom:3px double '+color,
      dotted:'border-bottom:2px dotted '+color,
      label:'background:'+color+';color:'+contrastInk(color)+';border-radius:3px;padding:1px 4px',
      tag:'border:1px solid '+color+';border-radius:4px;padding:0 4px'
    };
    for(const n of labels){
      const p=n.closest('p');
      const automatic=mode==='markdown'||n.hasAttribute('data-submission-auto');
      if(!p || fieldLabel.test(p.textContent)||n.closest('h1,h2,h3,h4,h5,h6,pre,code,a,mark,table,figure,figcaption,blockquote,[data-formula]') ||
         n.closest('span[style*="color"]') || n.querySelector('span[style*="color"],mark,a,code,img,[data-formula]') ||
         n.hasAttribute('data-source-ink') || (!automatic && (n.style.color || n.style.backgroundColor)))continue;
      // 允许模块样式覆盖模板预设的粗体装饰，保留作者手动标注的颜色。
      if(automatic){
        for(const prop of ['color','background','border','padding','border-radius'])n.style.removeProperty(prop);
      }
      if(look!=='plain')n.style.cssText+=';'+variants[look];
    }
  }
  // 编辑 HTML 时只重新排版由本站生成、且作者未手改样式的节点。
  // 比对行内样式而非文字，改正文、链接和图片地址不会把旧模板固定下来。
  const automaticTags=new Set('p strong b table th td code pre blockquote hr li ul ol a'.split(' '));
  function styleKey(node){
    const css=node.getAttribute('style')||'';
    let key=0;
    for(let i=0;i<css.length;i++)key=(Math.imul(key,31)+css.charCodeAt(i))|0;
    return (key>>>0).toString(36);
  }
  function hasAutoStyle(node){
    return node.hasAttribute('data-submission-auto') && node.dataset.submissionAuto===styleKey(node);
  }
  // 仅在生成可再次编辑的 HTML 时记录样式，普通输入和微信复制不做整篇比对。
  function recordTemplateStyles(root){
    for(const node of root.querySelectorAll('[data-submission-auto]'))node.dataset.submissionAuto=styleKey(node);
  }
  function styleBlocks(body,t,settings,mode,source){
    const modules={};
    const fromTemplate=mode==='markdown'||body.querySelector('[data-submission-auto]');
    for(const [key,choices] of Object.entries(blockLooks)){
      const chosen=settings[key];
      if(!chosen && (!t.modules || !fromTemplate))continue;
      let look=chosen?.look && chosen.look!=='theme'?chosen.look:t.modules?.[key];
      if(!look && chosen?.color!=='theme' && chosen?.color)look=choices[0];
      if(look)modules[key]=look;
    }
    const active=key=>Boolean(modules[key] && modules[key]!=='plain');
    const figures=(mode==='markdown'||active('image')||active('caption')) && body.querySelector('img');
    const qa=active('qa');
    // 转换成 HTML 后取消问答样式，要恢复原稿的软换行，不多出段落间距。
    if(!qa)for(const line of body.querySelectorAll('p[data-submission-soft]')){
      const prev=line.previousElementSibling;
      if(!prev?.matches('p[data-submission-auto]'))continue;
      prev.append(document.createElement('br'),...line.childNodes);
      line.remove();
    }
    if(qa||figures)splitRichLines(body,qa,figures,t);
    if(mode==='markdown')separateTableCaptions(body,source,t);
    // 拆出图注和问答后再应用段落设置，单换行和空行分段得到相同的正文排版。
    paragraphLayout(body,settings.body);
    formatPaperFields(body);
    const captions=pairForPrint(body);
    for(const [key,look] of Object.entries(modules)){
      const chosen=settings[key];
      // 外来 HTML 保持原排版，除非用户为该模块明确选择了样式。
      const autoOnly=mode==='html'&&!chosen;
      const targets=selector=>body.querySelectorAll(autoOnly?':is('+selector+')[data-submission-auto]':selector);
      const color=chosen && chosen.color!=='theme'?chosen.color:t.accent;
      const tint=amount=>'rgb('+[1,3,5].map(i=>Math.round(255+(parseInt(color.slice(i,i+2),16)-255)*amount)).join(',')+')';
      const pale=tint(.08),line=tint(.34);
      if(key==='table')styleDataTables(targets('table'),look,color,pale,line);
      if(key==='caption'&&look!=='plain'){
        const items=autoOnly?captions.filter(p=>p.hasAttribute('data-submission-auto')):captions;
        styleCaptions(items,body.style.color,look,color,pale);
      }
      if(key==='code')styleCode(targets('pre'),body.style.color,look,color,pale,line);
      if(key==='emphasis')styleEmphasis(targets('strong,b'),look,color,pale,line,mode);
      if(key==='image'){
        const frames={
          mat:'padding:10px;border:1px solid '+line+';background:#fff',
          soft:'padding:10px;border-radius:15px;background:'+pale,
          edge:'border:2px solid '+color+';padding:3px',
          gallery:'padding:14px 10px;background:'+t.ink+';border-bottom:5px solid '+color,
          film:'padding:6px 0;border-top:5px solid '+color+';border-bottom:5px solid '+color,
          offset:'padding:0 7px 7px 0;background:'+pale+';border-right:4px solid '+color+';border-bottom:4px solid '+color,
          polaroid:'padding:9px 9px 20px;border:1px solid '+line+';border-bottom:4px solid '+color+';background:white',
          album:'padding:7px;border:4px double '+color+';border-radius:6px',
          rim:'padding:10px 7px 7px;border-top:4px solid '+color+';background:'+pale,
          proof:'padding:7px;border:1px dashed '+color+';border-radius:4px',
          ground:'padding:0 0 5px;border-bottom:5px solid '+color,
          slide:'padding:10px 14px;background:'+color+';border-radius:12px'
        };
        for(const node of targets('p,figure')){
          if(node.closest('table,blockquote,pre,[data-formula],[data-submission-equation]') ||
             node.matches('figure p') || node.querySelectorAll('img').length!==1)continue;
          const img=node.querySelector('img');
          if(!img || img.closest('[data-tex],[data-formula],[data-mathml]') || img.matches('[data-wx-emoji]'))continue;
          if(node.nodeName==='P' && node.textContent.trim())continue;
          if(smallIllustration(img,body))continue;
          if(mode==='html'){
            const width=img.style.width || img.getAttribute('width') || img.dataset.w;
            if(!img.closest('figure') && !img.hasAttribute('data-asset-id') && !width)continue;
          }
          node.style.cssText+=';text-align:center;text-indent:0;box-sizing:border-box;max-width:100%;border:0;padding:0;border-radius:0;background-color:transparent;'+(frames[look]||'');
          if(look==='gallery')for(const caption of node.querySelectorAll('figcaption'))caption.style.color='#fff';
          if(look==='slide')for(const caption of node.querySelectorAll('figcaption'))caption.style.color=contrastInk(color);
        }
      }else if(key==='quote'){
        const quotes={
          note:'border-left:4px solid '+color+';background:'+pale,
          ticket:'border:1px dashed '+color+';border-radius:10px;background:'+pale,
          bracket:'border-left:3px solid '+color+';border-right:3px solid '+color,
          lead:'border-top:4px solid '+color+';background:'+pale,
          card:'border:1px solid '+line+';border-radius:15px;background:'+pale,
          aside:'border-right:4px solid '+color+';background:'+pale+';border-radius:11px 0 0 11px',
          rules:'border-top:3px double '+color+';border-bottom:3px double '+color,
          alert:'border:1px solid '+line+';border-left:8px solid '+color+';border-radius:5px',
          fold:'border-left:3px solid '+color+';border-top:1px solid '+line+';background:'+pale+';border-radius:0 16px 0 0',
          memo:'background:'+pale+';border-bottom:2px solid '+color+';padding:17px',
          dash:'border-top:1px dashed '+color+';border-bottom:1px dashed '+color,
          outline:'border:1px solid '+color+';padding:15px 18px'
        };
        for(const n of targets('blockquote')){
          n.style.cssText+=';border:0;border-radius:0;background-color:transparent;padding:12px 15px;'+(quotes[look]||'padding:0');
          const last=n.lastElementChild;
          if(last?.matches('p'))last.style.marginBottom='0';
        }
      }else if(key==='divider'){
        const rules={short:'width:17%;border-top:3px solid '+color,dashed:'width:94%;border-top:1px dashed '+color,
          double:'width:76%;border-top:4px double '+color,points:'width:14%;border-top:4px dotted '+color,
          start:'width:23%;margin-left:0;border-top:3px solid '+color,band:'width:100%;height:6px;background:'+line,
          end:'width:23%;margin-right:0;border-top:3px solid '+color,stitch:'width:51%;border-top:2px dashed '+color,
          dotline:'width:90%;border-top:2px dotted '+color,rule:'width:100%;border-top:1px solid '+color,
          pair:'width:62%;height:5px;border-top:2px solid '+color+';border-bottom:1px solid '+line,
          block:'width:9%;height:6px;border-radius:3px;background:'+color};
        for(const n of targets('hr')){
          n.style.cssText='height:0;padding:0;border:0;margin:24px auto;'+(rules[look]||'border-top:1px solid '+t.line);
        }
      }else if(key==='qa' && look!=='plain'){
        for(const p of targets('p')){
          if(p.closest('blockquote,table,li,figure,pre') || p.querySelector('img,br'))continue;
          const m=qaLead.exec(p.textContent);
          if(!m)continue;
          const q=/[问Q]/i.test(m[1]);
          p.dataset.submissionPart='qa';
          const frames={
            bubble:q?'margin-right:6%;background:'+pale+';border-radius:14px 14px 14px 2px':'margin-left:6%;border:1px solid '+line+';border-radius:14px 14px 2px 14px',
            rail:'border-left:4px solid '+(q?color:line),
            underline:q?'padding:4px 0;border-bottom:2px solid '+color:'padding:0 4px',
            box:'border:1px solid '+line+(q?';background:'+pale+';margin-bottom:0;border-bottom:0':''),
            indent:q?'padding:0':'padding:1px 12px;margin-left:1em;border-left:2px solid '+color,
            interview:q?'padding:9px 0;border-top:1px solid '+color:'padding:0 0 0 1em',
            brief:q?'padding:0':'background:'+pale+';border-right:4px solid '+color,
            thread:'border-left:2px solid '+color+(q?';margin-bottom:0;background:'+pale:''),
            dialog:q?'border-left:4px solid '+color+';margin-right:7%':'border-right:4px solid '+line+';margin-left:7%;background:'+pale,
            faq:q?'border-top:2px solid '+color+';margin-bottom:0;background:'+pale:'border-bottom:1px solid '+line,
            reply:q?'border:1px dashed '+line+';border-radius:10px':'padding:0 0 10px;border-bottom:1px dashed '+color,
            seminar:q?'border:1px solid '+color+';border-radius:7px':'border-left:3px double '+color+';padding:2px 11px'
          };
          p.style.cssText+=';text-indent:0;box-sizing:border-box;width:auto;max-width:100%;margin:0 0 12px;padding:10px 13px;'+(q?'font-weight:700;':'')+frames[look];
        }
      }
    }
  }
  function decorate(n,tag,t) {
    // 模板也能把普通段落排为图注。切换 HTML 时需保留这种区别。
    if(tag==='figcaption' && n.nodeName==='P')n.dataset.submissionPart='caption';
    const heading=/^h([1-6])$/.exec(tag);
    if(heading){
      const level=Number(heading[1]),preset=headingPreset(t,level);
      // Keep the preset's heading face when preparing rich text for WeChat.
      n.dataset.submissionFont='';
      n.style.cssText='font:700 '+(preset.size||headingSizes[level])+'px/'+(preset.leading||1.48)+' '+t.heading+';color:'+(preset.color||t.accent)+
        ';margin:'+(preset.margin||(level<=2?'28px':'20px')+' 0 12px')+';text-align:left;letter-spacing:inherit;overflow-wrap:anywhere;'+
        (level===1?'padding-bottom:8px;border-bottom:2px solid '+t.accent:level===2?'padding-left:11px;border-left:4px solid '+t.accent:'');
      if(level===2 && t.motif){
        n.style.border='0';n.style.padding='0';
        if(t.motif==='underline'){n.style.borderBottom='1px solid '+t.line;n.style.paddingBottom='6px';}
        if(t.motif==='double'){n.style.borderTop='3px double '+t.line;n.style.paddingTop='9px';}
        if(t.motif==='band'){n.style.backgroundColor=t.pale;n.style.padding='6px 12px';n.style.borderLeft='3px solid '+t.accent;}
        if(t.motif==='rule'){n.style.borderBottom='2px solid '+t.line;n.style.paddingBottom='5px';n.style.letterSpacing='0.04em';}
      }
      if(t.blocks?.[tag])n.style.cssText+=t.blocks[tag];
      return;
    }
    const styles={
      p:'margin:0 0 15px;line-height:1.85;text-align:justify;overflow-wrap:anywhere;',
      a:'color:'+t.accent+';text-decoration:underline;overflow-wrap:anywhere;',
      blockquote:'margin:17px 0;padding:12px 15px;border-left:3px solid '+t.accent+';background:'+t.pale+';color:'+t.ink+';line-height:1.8;',
      code:'font-size:0.92em;font-family:Menlo,Consolas,monospace;color:'+t.accent+';background:'+t.pale+';padding:1px 3px;',
      kbd:'font-family:Menlo,Consolas,monospace;background:'+t.pale+';padding:1px 4px;',
      pre:'margin:16px 0;padding:13px 15px;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left;background:'+t.pale+';border:1px solid '+t.line+';font:14px/1.65 Menlo,Consolas,monospace;',
      img:'max-width:100%;height:auto;vertical-align:middle;',
      table:'width:100%;border-collapse:collapse;table-layout:fixed;margin:17px 0;font-size:14px;line-height:1.6;',
      th:'padding:8px 9px;text-align:left;border:1px solid '+t.line+';background:'+t.pale+';color:'+t.accent+';font-weight:700;overflow-wrap:anywhere;',
      td:'padding:8px 9px;border:1px solid '+t.line+';overflow-wrap:anywhere;vertical-align:top;',
      caption:'font-size:14px;color:'+t.accent+';margin-bottom:6px;',
      ol:'margin:12px 0 18px;padding-left:1.65em;list-style-type:decimal;',
      ul:'margin:12px 0 18px;padding-left:1.5em;list-style-type:disc;',
      li:'margin:5px 0;line-height:1.8;text-align:justify;overflow-wrap:anywhere;',
      figure:'margin:18px 0;text-align:center;',
      figcaption:'margin:7px 0 14px;text-align:center;font-size:13px;line-height:1.65;color:#536375;',
      hr:'border:0;border-top:1px solid '+t.line+';margin:23px 0;',
      strong:'font-weight:700;',b:'font-weight:700;',u:'text-decoration:underline;',
      s:'text-decoration:line-through;',del:'text-decoration:line-through;',em:'font-style:italic;',i:'font-style:italic;',
      sub:'vertical-align:sub;font-size:0.76em;',sup:'vertical-align:super;font-size:0.76em;',
      mark:'color:'+t.ink+';background:#fff0ac;',small:'font-size:0.86em;',dt:'font-weight:700;',dd:'margin-left:1.5em;'
    };
    if(styles[tag])n.style.cssText=styles[tag]+(t.blocks?.[tag]||'');
    if(tag==='pre'||tag==='code'||tag==='kbd')n.dataset.submissionFont='';
  }
  const safeColor=v=>v.length<80 && !/[;\\()]/.test(v) && /^(?:#[a-f\d]{3,8}|[a-z]{3,22})$/i.test(v) ||
    /^(?:rgb|hsl)a?\([\d.,% +/\-a-z]+\)$/i.test(v) && v.length<90;
  // Read individual CSSOM longhands. Shorthands from WeChat templates then
  // retain their meaning without importing arbitrary CSS or page positioning.
  function layoutLength(value,limit=2048,negative=false) {
    const match=/^(-?\d+(?:\.\d+)?)(px|pt|em|rem|%)$/.exec(value);
    if(!match)return value==='0';
    const number=Number(match[1]);
    const bound=match[2]==='%'?100:match[2]==='px'?limit:match[2]==='pt'?limit*0.75:limit/16;
    return (negative || number>=0) && Math.abs(number)<=bound;
  }
  function backgroundUrl(src) {
    // 微信深色模式会在 CSS 中解析颜色名。编码 Base64 分隔符，避免把 “+Red+” 等片段当作颜色。
    if(rasterPrefix.test(src)){
      const start=src.indexOf(',')+1;
      src=src.slice(0,start)+encodeURIComponent(src.slice(start));
    }
    return 'url('+JSON.stringify(src)+')';
  }
  function singleBackgroundUrl(css) {
    const src=/^url\("([^"\\]+)"\)$/.exec(css.backgroundImage)?.[1]||'';
    if(!/^data:image\/\w+;base64,/i.test(src))return src;
    return src.replace(/%2B|%2F|%3D/gi,part=>decodeURIComponent(part));
  }
  const layoutKeywords={
    display:/^(block|inline|inline-block|flex|inline-flex)$/,
    listStyleType:/^(disc|circle|square|none|decimal|decimal-leading-zero|(upper|lower)-(alpha|roman))$/,
    fontVariantNumeric:/^(normal|tabular-nums|proportional-nums)$/,
    tableLayout:/^(auto|fixed)$/,borderCollapse:/^(collapse|separate)$/,verticalAlign:/^(baseline|top|middle|bottom|sub|super|text-top|text-bottom)$/,
    boxSizing:/^(border-box|content-box)$/,flexDirection:/^(row|column)(-reverse)?$/,flexWrap:/^(nowrap|wrap|wrap-reverse)$/,
    justifyContent:/^(center|flex-start|flex-end|space-(between|around|evenly))$/,
    alignItems:/^(start|end|center|baseline|flex-start|flex-end|stretch)$/,
    alignSelf:/^(auto|start|end|center|baseline|flex-start|flex-end|stretch)$/,
    overflowX:/^(auto|hidden|clip|scroll)$/,overflowY:/^(auto|hidden|clip|scroll)$/,
    wordBreak:/^(normal|break-word|break-all|keep-all)$/,overflowWrap:/^(normal|break-word|anywhere)$/,
    transform:/^rotate(?:X|Y)?\(-?\d{1,3}(?:\.\d+)?deg\)$/,zIndex:/^-?\d$/
  };
  function importLayout(css,out) {
    for(const prop of ['width','maxWidth','height','maxHeight','minHeight']){
      const value=css[prop];
      if(layoutLength(value) || value==='auto' && (prop==='width'||prop==='height'))out[prop]=value;
    }
    if(out.width && !out.maxWidth)out.maxWidth='100%';
    for(const side of ['Top','Right','Bottom','Left']){
      const margin=css['margin'+side],padding=css['padding'+side];
      if(margin==='auto'||layoutLength(margin,512,true))out['margin'+side]=margin;
      if(layoutLength(padding,512))out['padding'+side]=padding;
    }
    for(const prop of ['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius','rowGap','columnGap']){
      if(layoutLength(css[prop],512))out[prop]=css[prop];
    }
    for(const [prop,pattern] of Object.entries(layoutKeywords))if(pattern.test(css[prop]))out[prop]=css[prop];
    for(const prop of ['flexGrow','flexShrink'])if(/^\d$/.test(css[prop]))out[prop]=css[prop];
    if(layoutLength(css.flexBasis)||css.flexBasis==='auto')out.flexBasis=css.flexBasis;
  }
  // These blocks already have manuscript typography. Start from a neutral
  // box so our Markdown margins, rules and cell padding do not leak into it.
  const importedBlocks={
    p:'margin:0;line-height:inherit;text-align:inherit;',
    blockquote:'margin:0;color:inherit;line-height:inherit;',
    strong:'font-weight:700;',b:'font-weight:700;',s:'text-decoration:line-through;',del:'text-decoration:line-through;',
    ol:'margin:0;padding-left:1.65em;list-style-type:decimal;',ul:'margin:0;padding-left:1.5em;list-style-type:disc;',
    li:'margin:0;line-height:inherit;text-align:inherit;',figure:'margin:0;',figcaption:'margin:0;',
    table:'margin:0;max-width:100%;border-collapse:collapse;table-layout:auto;font:inherit;',
    th:'border:0;padding:0;overflow-wrap:anywhere;',td:'border:0;padding:0;overflow-wrap:anywhere;'
  };
  function importStyle(from,to) {
    const css=from.style;
    if(!css || !css.length && from.tagName!=='FONT')return;
    importLayout(css,to.style);
    for(const prop of ['color','background-color','border-color']){
      const val=css.getPropertyValue(prop);
      if(safeColor(val)){
        to.style.setProperty(prop,val);
        if(prop!=='border-color' && inkTags.has(to.localName))to.dataset.sourceInk=(to.dataset.sourceInk?to.dataset.sourceInk+' ':'')+prop;
      }
    }
    if(/^(?:left|right|center|justify|inherit)$/.test(css.textAlign))to.style.textAlign=css.textAlign;
    if(/^(?:bold|normal|[1-9]00|650)$/.test(css.fontWeight))to.style.fontWeight=css.fontWeight;
    if(/^(?:italic|oblique|normal)$/.test(css.fontStyle))to.style.fontStyle=css.fontStyle;
    if(/^(?:none|underline|line-through|overline)(?: (?:underline|line-through|overline))*$/.test(css.textDecorationLine))to.style.textDecorationLine=css.textDecorationLine;
    if(layoutLength(css.fontSize,52) || /^\d+(?:\.\d+)?%$/.test(css.fontSize) && parseFloat(css.fontSize)<=300)
      to.style.fontSize=css.fontSize;
    if(css.fontFamily.length<=256 && /^[\p{L}\p{N}\s'".,_-]+$/u.test(css.fontFamily)){
      to.style.fontFamily=css.fontFamily;to.dataset.submissionFont='';
    }
    if(/^(?:normal|pre-wrap|pre-line|break-spaces)$/.test(css.whiteSpace))to.style.whiteSpace=css.whiteSpace;
    for(const prop of ['letter-spacing','text-indent']){
      const val=css.getPropertyValue(prop);
      if(/^[+-]?\d+(?:\.\d+)?(?:px|em)$/.test(val) && Math.abs(parseFloat(val))<=32)to.style.setProperty(prop,val);
    }
    const line=css.lineHeight;
    if(line==='inherit'||line==='normal'||layoutLength(line,128)||
       (/^\d+(?:\.\d+)?%$/.test(line) && parseFloat(line)<=400)||
       (/^\d+(?:\.\d+)?$/.test(line) && Number(line)<=4))to.style.lineHeight=line;
    for(const side of ['top','right','bottom','left']){
      const kind=css.getPropertyValue('border-'+side+'-style'),color=css.getPropertyValue('border-'+side+'-color'),w=css.getPropertyValue('border-'+side+'-width');
      const prop='border-'+side;
      if(/^(none|hidden|solid|dashed|dotted|double)$/.test(kind))to.style.setProperty(prop+'-style',kind);
      if(/^\d+(?:\.\d+)?(?:px|pt)$/.test(w) && layoutLength(w,8))to.style.setProperty(prop+'-width',w);
      if(safeColor(color))to.style.setProperty(prop+'-color',color);
    }
    if(!css.color && from.tagName==='FONT' && safeColor(from.getAttribute('color')||''))to.style.color=from.getAttribute('color');
  }
  function putBitmap(img,data,display) {
    img.src=data.src;img.dataset.w=String(data.pixelWidth);img.style.cssText='max-width:100%;height:auto;width:'+(data.width/16)+'em;'+
      (display?'display:inline-block;vertical-align:middle;':'display:inline-block;vertical-align:'+data.baseline.toFixed(2)+'px;');
  }
  // Only our complete, top-level article envelope carries editable settings.
  // A pasted fragment or an arbitrary embedded article remains ordinary prose.
  function standaloneArticle(fragment) {
    const top=[...fragment.children].filter(el=>!['META','TITLE','STYLE','LINK'].includes(el.tagName));
    const root=top.length===1 && top[0];
    const own=root?.tagName==='MAIN' && root.childElementCount===1?root.firstElementChild:root;
    if(own?.tagName!=='ARTICLE' || !own.lastElementChild?.matches('section[data-submission-body]'))return null;
    return own.childElementCount===1 || (own.childElementCount===2 && own.firstElementChild.matches('section[data-submission-meta]'))?own:null;
  }
  function htmlContent(fragment) {
    return fragment.querySelector('#js_content') || standaloneArticle(fragment)?.lastElementChild || fragment;
  }
  function headingText(inline){
    return (inline.children||[]).map(t=>{
      if(t.type==='softbreak'||t.type==='hardbreak')return ' ';
      return ['text','code_inline','submission_math','image'].includes(t.type)?t.content:'';
    }).join('').trim();
  }
  function manuscriptTitle(source,mode) {
    if(mode==='markdown'){
      const tokens=parser().parse(source,{equations:[]});
      if(tokens[0]?.type!=='html_block')return tokens[0]?.type==='heading_open' && tokens[0].tag==='h1'?headingText(tokens[1]):'';
      source=tokens[0].content;
    }
    const t=document.createElement('template');t.innerHTML=source;
    return htmlTitle(t.content);
  }
  function htmlTitle(fragment) {
    const body=htmlContent(fragment);
    const own=standaloneArticle(fragment)?.querySelector(':scope > [data-submission-meta] > h1');
    const title=own || (body.id==='js_content' && fragment.querySelector('#activity-name'));
    if(title)return title.textContent.trim();
    let first=body;
    while(first && (first===body||['DIV','SECTION','ARTICLE','MAIN'].includes(first.nodeName))){
      first=[...first.childNodes].find(n=>n.nodeType===3?n.textContent.trim():
        n.nodeType===1 && !omit.has(n.localName) && !n.hidden && n.style?.display!=='none');
    }
    return (first?.nodeName==='H1'?first.textContent:[...fragment.children].find(n=>n.tagName==='TITLE')?.textContent)?.trim()||'';
  }
  function layoutFromHtml(source) {
    if(typeof source!=='string' || !source.includes('data-submission-layout'))return null;
    const template=document.createElement('template');template.innerHTML=source;
    const encoded=standaloneArticle(template.content)?.dataset.submissionLayout;
    if(!encoded || encoded.length>4000)return null;
    try{
      const data=JSON.parse(encoded);
      if(!data || data.version!==1 || typeof data.theme!=='string' || !Object.hasOwn(themes,data.theme))return null;
      return {theme:data.theme,headingStyles:normalizeHeadingStyles(data.headingStyles)};
    }catch{return null;}
  }

  const resourceLabel=/^[\s\u200b\u2060\ufeff]*(?:代码链接|下载链接)[\s\u200b\u2060\ufeff]*[:：]/u;
  const fieldLabel=/(?:(?:论文|中文|英文)?(?:题目|标题)|发表(?:时间|年份|会议|期刊|信息)?|(?:论文|通讯)?作者|(?:作者|第一作者|所属)?单位|研究团队|会议或期刊|年份|(?:论文|代码|项目|下载)(?:地址|链接)|署名|论文|DOI)[\s\u200b\u2060\ufeff]*[:：]/iu;
  const fieldPrefix=new RegExp('^[\\s\\u200b\\u2060\\ufeff]*'+fieldLabel.source,'iu');
  const fieldSpace=/^[\s\u200b\u2060\ufeff]+/u;
  function textLines(nodes){
    const lines=[[]];
    function visit(n){
      if(n.nodeType===3)lines[lines.length-1].push(n);
      else if(n.nodeName==='BR')lines.push([]);
      else for(const child of n.childNodes)visit(child);
    }
    for(const node of nodes)visit(node);
    return lines;
  }
  const joined=nodes=>nodes.map(n=>n.data).join('');
  function groupLooseHtmlFields(body){
    // Partial rich-text selections need not include their paragraph tag. Give
    // only unwrapped metadata a paragraph, keeping sibling headings and prose
    // and any real author-supplied paragraph or layout container intact.
    if(!fieldLabel.test(body.textContent))return;
    const blockSelector=[...blockTags].join(',');
    const isBlock=n=>n.nodeType===1 && (blockTags.has(n.localName) || n.querySelector(blockSelector));
    for(const parent of [body,...body.querySelectorAll('section,div,article')]){
      if(parent.closest('blockquote,table,figure,pre,li') || /flex|grid/.test(parent.style.display))continue;
      const children=[...parent.childNodes];
      if(parent!==body && parent.localName!=='article' && !children.some(isBlock))continue;
      let run=[];
      function finish(){
        if(run.length && fieldLabel.test(run.map(n=>n.textContent).join('')) &&
            textLines(run).some(line=>fieldPrefix.test(joined(line)) &&
              !line.find(n=>n.data.replace(fieldSpace,''))?.parentElement.closest('code,pre,kbd,a'))){
          const p=body.ownerDocument.createElement('p');p.style.margin='0';
          run[0].before(p);
          for(const node of run)p.append(node);
        }
        run=[];
      }
      for(const n of children){if(isBlock(n))finish();else run.push(n);}
      finish();
    }
  }
  // 预览和复制使用相同的识别条件，保留普通列表、编号和嵌套内容。
  function paperFieldLists(body) {
    return [...body.querySelectorAll('ul,ol')].filter(list=>{
      if(!list.children.length || list.closest('li,blockquote,pre,table,figure') ||
         list.querySelector('ul,ol,p,div,section,article,blockquote,pre,figure,table,h1,h2,h3,h4,h5,h6') ||
         [...list.childNodes].some(n=>n.nodeType===3 && n.data.trim()))return false;
      return [...list.children].every(item=>item.localName==='li' &&
        (item.style.listStyleType || list.style.listStyleType)==='none' && fieldPrefix.test(item.textContent));
    });
  }
  function paperLines(block) {
    const lines=textLines(block.childNodes);
    if(lines.length<2 || block.querySelector('img,svg,[data-submission-equation]'))return lines;
    // 旧稿可能在冒号前或后留下一个软换行。保留空行、下一字段和独占一行的地址。
    const breaks=block.querySelectorAll('br'),result=[lines[0]];
    for(let i=1;i<lines.length;i++){
      const previous=result[result.length-1],next=lines[i];
      const first=joined(previous).trimEnd(),second=joined(next).replace(fieldSpace,'');
      const label=first.match(fieldPrefix)?.[0];
      const atColon=label?first===label && !resourceLabel.test(label):
        /^[:：]/u.test(second) && fieldPrefix.test(first+second);
      if(atColon && second && !fieldPrefix.test(second) && !breaks[i-1].closest('pre,code,kbd,a') &&
          !previous.some(n=>n.parentElement.closest('code,kbd,a'))){
        breaks[i-1].remove();
        for(const n of next){n.data=n.data.replace(fieldSpace,'');if(n.data)break;}
        previous.push(...next);
      }else result.push(next);
    }
    return result;
  }
  function inlineFieldStart(nodes,length,block) {
    // 只处理字段名、冒号和内容开头的整行容器，保留链接、颜色、上标和后续手动排版。
    for(const node of nodes){
      for(let el=node.parentElement;el && el!==block;el=el.parentElement){
        if(!el.matches('strong,b,span,em,i,a') || el.hasAttribute('data-submission-equation'))continue;
        if(el.style.display==='block' || el.style.display==='inline-block' && el.style.width==='100%'){
          el.style.display='inline';el.style.removeProperty('width');
        }
      }
      if(node.data.slice(Math.max(length,0)).replace(fieldSpace,''))break;
      length-=node.length;
    }
  }
  function formatPaperFields(body) {
    if(!fieldLabel.test(body.textContent))return;
    const leaf=block=>block && block.matches('p,section,div') &&
      !block.closest('pre,table,ul,ol,blockquote,figure') &&
      !block.querySelector('p,div,section,article,pre,table,ul,ol,blockquote,figure,h1,h2,h3,h4');
    function align(nodes,block,firstLine) {
      for(const node of nodes){
        const clean=node.data.replace(fieldSpace,'');
        if(clean!==node.data)node.data=clean;
        if(!clean){
          let el=node.parentElement;
          while(el && el!==block && el.matches('span,strong,b,i,em,code,mark') &&
              !el.textContent && !el.querySelector('img,svg,br')){
            const up=el.parentElement;el.remove();el=up;
          }
          continue;
        }
        for(let el=node.parentElement;el && el!==block;el=el.parentElement){
          el.style.paddingLeft='0';el.style.marginLeft='0';el.style.textIndent='0';
          el.style.borderLeftWidth='0';
        }
        if(firstLine){
          block.style.textIndent='0';block.style.textAlign='left';
          block.style.marginLeft='0';block.style.paddingLeft='0';
        }
        break;
      }
    }
    const urlLine=nodes=>/^(?:https?:\/\/|www\.)/i.test(joined(nodes).replace(fieldSpace,'')) ||
      nodes.find(n=>n.data.replace(fieldSpace,''))?.parentElement.closest('a[href]');
    const blocks=[...body.querySelectorAll('p,section,div')].filter(leaf);
    for(const list of paperFieldLists(body))blocks.push(...list.children);
    for(const block of blocks){
      if(!fieldLabel.test(block.textContent))continue;
      const lines=paperLines(block);
      const infoBlock=fieldPrefix.test(joined(lines[0]));
      lines.forEach((nodes,i)=>{
        const text=joined(nodes),label=text.match(fieldPrefix)?.[0];
        if(!label || nodes.find(n=>n.data.replace(fieldSpace,''))?.parentElement.closest('code,pre,kbd,a'))return;
        inlineFieldStart(nodes,label.length,block);
        // 与微信复制时的独立段落对齐，仅代码和下载地址另起一行。
        if(!resourceLabel.test(label)){align(nodes,block,i===0);return;}
        const tail=text.slice(label.length);
        if(tail.replace(fieldSpace,'')){
          // Find the colon even when the label and its punctuation have
          // different styles. Insert the break outside the label when possible.
          let end=label.length,ix=0;
          while(end>nodes[ix].length)end-=nodes[ix++].length;
          const last=nodes[ix],value=nodes.slice(ix+1);
          if(end<last.length)value.unshift(last.splitText(end));
          let after=last;
          while(!after.nextSibling && after.parentNode!==block)after=after.parentNode;
          after.after(block.ownerDocument.createElement('br'));
          align(value,block,false);
        }else {
          // Remove invisible leftovers *after* a bare colon as well. They
          // otherwise masquerade as a value when the clipboard groups rows.
          let remaining=tail.length;
          for(let j=nodes.length-1;remaining>0 && j>=0;j--){
            const n=nodes[j],count=Math.min(remaining,n.length);
            n.deleteData(n.length-count,count);remaining-=count;
          }
          if(i+1<lines.length){
            if(urlLine(lines[i+1]))align(lines[i+1],block,false);
          }else{
            const next=block.nextElementSibling;
            if(leaf(next)){
              const [value]=textLines(next.childNodes);
              if(urlLine(value)){
                align(value,next,true);block.style.marginBottom='0';next.style.marginTop='0';
              }
            }
          }
        }
        align(nodes,block,i===0 || infoBlock);
      });
    }
  }

  const titleStyle='margin-top:0;font-size:27px;';
  const hasTitleStyle=h=>h.dataset.headingLayout && h.dataset.headingLayout!==titleStyle;
  async function render({mode='markdown',source='',theme=defaultTheme,headingStyles,resolveImage,retainImage,title='',inferTitle=false,generatedHtml,sources,meta}={}) {
    // 试排和正式排版都从同一份原稿计算，不叠加上一款模板生成的内联样式。
    const fromMarkdown=mode==='html' && generatedHtml===true && typeof sources?.markdown==='string';
    if(fromMarkdown){mode='markdown';source=sources.markdown;}
    const t=Object.hasOwn(themes,theme)?themes[theme]:themes[defaultTheme],settings=normalizeHeadingStyles(headingStyles),warnings=new Set(),tasks=[],equations=[];
    const template=document.createElement('template');
    const sourceRanges=mode==='html'?new Map():markdownSource(template,String(source),equations);
    let renderMath,retryMath=false;
    const loadMath=()=>renderMath ??= getMath();
    if(mode==='html')template.innerHTML=String(source);
    // A paste of a whole WeChat article often includes the surrounding site chrome.
    const fragment=template.content;
    const input=mode==='html'?htmlContent(fragment):fragment;
    // 复用本次解析的标题，避免每次编辑都为标题单独解析整篇长稿。
    if(inferTitle){
      const first=fragment.firstElementChild;
      const heading=first?.tagName==='H1' && sourceRanges.get(first)?.heading;
      title=(mode==='html'||sourceRanges.get(first)?.html)?htmlTitle(fragment):heading?headingText(heading):'';
    }
    const wechatDraft=mode==='html' && (input.id==='js_content' || Boolean(input.querySelector('[data-mpa-action-id],img.wxw-img,mp-style-type')));
    const article=document.createElement('article');
    // 隔离主站的正文字距和标题紧排，具体模板和来稿的显式字距仍然优先。
    article.style.cssText='width:100%;max-width:100%;box-sizing:border-box;font:16px/1.85 '+baseFont+';color:'+t.ink+';text-align:justify;letter-spacing:normal;overflow-wrap:anywhere;word-break:normal;';
    article.dataset.submissionFont='';
    if(mode==='html')article.style.isolation='isolate';
    article.lang='zh-CN';
    article.dataset.submissionLayout=JSON.stringify({version:1,theme:Object.hasOwn(themes,theme)?theme:defaultTheme,headingStyles:settings});
    // 单独保留底色。接收端即使移除背景图片也能显示相同色系的浅色纸面。
    Object.assign(article.style,paperPaint(settings,theme));applyType(article,settings.body);
    // 来稿的编辑器容器已有留白时，避免叠加 DIY 模板的页边距。
    const hasOwnInset=mode==='html' && input.firstElementChild?.matches('section[data-tool="mdnice编辑器"],section[data-mpa-md-root]') &&
      input.firstElementChild.style.paddingLeft;
    if(t.paperInset && !((t===themes.ximengyellow||t===themes.ximengblue) && hasOwnInset))article.style.padding=t.paperInset;
    const body=document.createElement('section');body.dataset.submissionBody='';
    body.style.cssText='width:100%;max-width:100%;box-sizing:border-box;color:'+t.ink+';font-size:16px;line-height:1.85;text-align:justify;overflow-wrap:anywhere;';
    if(t.bodyFace)applyType(body,{font:t.bodyFace,size:'theme',color:'theme'});
    // The selected root can be the original WeChat body or the body of an
    // exported article. Its children alone cannot carry its insets or paint.
    if(input.nodeType===1 && input.hasAttribute('style') && !hasAutoStyle(input)){
      importStyle(input,body);importBackground(input,body);
    }else body.dataset.submissionAuto='';
    applyType(body,settings.body);
    if(title){
      const meta=document.createElement('section');meta.dataset.submissionMeta='';
      const h=document.createElement('h1');decorate(h,'h1',t);
      h.style.cssText+=';'+titleStyle;h.dataset.headingLayout=titleStyle;h.textContent=title;
      meta.append(h);article.append(meta);
    }
    article.append(body);
    function placeholder(label) {
      const n=document.createElement('span');n.style.cssText='font-size:14px;color:#825411;background:#fff4d3;overflow-wrap:anywhere;';
      n.textContent=label;return n;
    }
    function replacePreservingRange(from,to) {
      if(from.hasAttribute('data-source-start')){
        to.dataset.sourceStart=from.dataset.sourceStart;to.dataset.sourceEnd=from.dataset.sourceEnd;
      }
      from.replaceWith(to);
    }
    function equation(tex,display,kind='tex') {
      const holder=document.createElement('span');
      holder.dataset.submissionEquation='';
      holder.style.cssText=display?'display:block;max-width:100%;text-align:center;margin:17px 0;':'display:inline;';
      tasks.push(formula(tex,display,kind,loadMath).then(xml=>{
        const math=document.createElement('span');
        if(kind==='tex')math.dataset.formula=tex;else math.dataset.mathml=tex;
        if(display)math.setAttribute('display','true');
        const svg=document.importNode(new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,true);
        const label=kind==='tex'?tex:'数学公式 '+new DOMParser().parseFromString(tex,'application/xml').documentElement.textContent;
        svg.setAttribute('aria-label',label);
        const title=document.createElementNS(SVGNS,'title');title.textContent=label;svg.prepend(title);
        math.append(svg);holder.append(math);
      }).catch(error=>{
        const unavailable=error?.name==='MathStartupError';
        if(unavailable)retryMath=true;
        warnings.add(unavailable?'公式组件未能加载，可在网络恢复后重试。':'有公式未能排版，原式已在预览中标出。请检查括号、命令和分隔符。');
        const raw=placeholder(unavailable?(kind==='tex'?tex:'MathML 公式暂未显示'):(kind==='tex'?'公式待修正：'+tex:'MathML 公式待修正'));
        raw.dataset.invalidFormula=kind==='tex'?tex:'MathML 公式';
        if(kind==='tex'){raw.dataset.tex=tex;raw.dataset.display=display?'block':'inline';}
        holder.replaceChildren(raw);
      }));
      return holder;
    }
    async function rasterVector(node) {
      const budget={nodes:0},cleaned=safeSvg(node,0,budget);
      // Some MathJax copies refer to font outlines stored in a sibling SVG.
      // Copy only referenced local shapes into this standalone rendering.
      const defs=document.createElementNS(SVGNS,'defs');
      const available=new Set([...cleaned.querySelectorAll('[id]')].map(el=>el.id));
      const pending=[...cleaned.querySelectorAll('use')];
      for(let i=0;i<pending.length&&i<1500;i++){
        const ref=pending[i].getAttribute('href')||'';
        if(!/^#[\w:.-]+$/.test(ref) || available.has(ref.slice(1)))continue;
        const original=input.querySelector('#'+CSS.escape(ref.slice(1)));
        if(!original || original.namespaceURI!==SVGNS)continue;
        const shape=safeSvg(original,0,budget);if(!shape)continue;
        available.add(ref.slice(1));defs.append(shape);pending.push(...shape.querySelectorAll('use'));
      }
      if(defs.childNodes.length)cleaned.prepend(defs);
      const width=node.getAttribute('width')||'',height=node.getAttribute('height')||'';
      const vb=(cleaned.getAttribute('viewBox')||'').split(/[ ,]+/).map(Number);
      if((!width||width.endsWith('%'))&&vb[2]>0)cleaned.setAttribute('width',vb[2]);
      if((!height||height.endsWith('%'))&&vb[3]>0)cleaned.setAttribute('height',vb[3]);
      if(node.style?.minWidth && /^[\d.]+ex$/.test(node.style.minWidth))cleaned.style.minWidth=node.style.minWidth;
      if(node.style?.verticalAlign && /^-?[\d.]+ex$/.test(node.style.verticalAlign))cleaned.style.verticalAlign=node.style.verticalAlign;
      return pixels(cleaned);
    }
    function embeddedVector(uri){
      const comma=uri.indexOf(','),type=uri.slice(0,comma);
      if(comma<0||!/^data:image\/svg\+xml(?:;charset=[a-z0-9_-]+)?(?:;base64)?$/i.test(type) || uri.length>4*1024*1024)return null;
      let xml;
      try {
        const value=uri.slice(comma+1);
        xml=/;base64$/i.test(type)?new TextDecoder().decode(Uint8Array.from(atob(value),c=>c.charCodeAt(0))):decodeURIComponent(value);
        if(/<!DOCTYPE|<!ENTITY/i.test(xml))return null;
        const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
        return doc.documentElement.namespaceURI===SVGNS && doc.documentElement.localName==='svg' && !doc.querySelector('parsererror')? doc.documentElement : null;
      }catch{return null;}
    }
    function importBackground(from,to) {
      const css=from.style,src=singleBackgroundUrl(css);
      if(src){
        tasks.push(Promise.resolve().then(async()=>{
          let mapped;
          if(resolveImage){try{mapped=await resolveImage(src,from);}catch{}}
          const url=safeImage(typeof mapped==='string'?mapped:mapped?.src,true) || wechatImageUrl(src) || (rasterPrefix.test(src)?src:'');
          if(url)to.style.backgroundImage=backgroundUrl(url);
          else if(localImageRef(src.trim())){
            const name=src.split(/[?#]/,1)[0].split('/').pop().slice(0,80);
            to.dataset.missingImage='排版背景'+(name?' · '+name:'');
            pendingLocalImages.set(to,{background:src});
            warnings.add('有本地背景图尚未加载，请在「图片与公式」中添加同名原图。');
          }
        }));
      }else if(/^linear-gradient\([a-z\d.,%#() +/\-]+\)$/i.test(css.backgroundImage) &&
          !css.backgroundImage.replace(/(?:linear-gradient|rgba?|hsla?)\(/gi,'').includes('(')){
        to.style.backgroundImage=css.backgroundImage;
      }else return;
      if(css.backgroundSize.split(' ').every(v=>['auto','cover','contain'].includes(v)||layoutLength(v)))to.style.backgroundSize=css.backgroundSize;
      if(css.backgroundPosition.split(' ').every(v=>['left','right','center','top','bottom'].includes(v)||layoutLength(v,2048,true)))to.style.backgroundPosition=css.backgroundPosition;
      if(/^(?:repeat|no-repeat|repeat-x|repeat-y)(?: (?:repeat|no-repeat))?$/.test(css.backgroundRepeat))to.style.backgroundRepeat=css.backgroundRepeat;
    }
    function importedImage(from,html) {
      const img=document.createElement('img');decorate(img,'img',t);
      const alt=from.getAttribute('alt')||'';img.alt=alt;img.referrerPolicy='no-referrer';
      const caption=from.getAttribute('title');if(caption)img.title=caption;
      const sources=Array.from(new Set(['data-src','data-original','src'].map(k=>from.getAttribute(k)).filter(Boolean)));
      const rawTex=from.getAttribute('data-tex')||from.getAttribute('data-latex');
      if(rawTex)return equation(rawTex,from.dataset.display==='block');
      const declared=from.getAttribute('data-w')||'';
      if(/^[1-9]\d{0,5}$/.test(declared))img.dataset.w=declared;
      if(html || from.hasAttribute('style') || from.hasAttribute('width') || from.hasAttribute('height')){
        importStyle(from,img);
        // data-w records the original bitmap, not its on-page width. An auto
        // image keeps its intrinsic size and fits the nearest sized wrapper.
        for(const prop of ['width','height']){
          const value=from.getAttribute(prop)||'';
          if(!from.style[prop] && /^\d+(?:\.\d+)?%?$/.test(value)){
            const length=value.endsWith('%')?value:value+'px';
            if(layoutLength(length,16384))img.style[prop]=length;
          }
        }
        // A WeChat editor records the desktop pixel dimensions. Keep their
        // ratio as the column narrows, including while the image is loading.
        const width=img.style.width,height=img.style.height;
        if(/^\d+(?:\.\d+)?px$/.test(width) && /^\d+(?:\.\d+)?px$/.test(height) && parseFloat(width)>0 && parseFloat(height)>0){
          img.style.aspectRatio=parseFloat(width)+' / '+parseFloat(height);
          img.style.height='auto';
        }else if(/^\d+(?:\.\d+)?(?: \/ \d+(?:\.\d+)?)?$/.test(from.style.aspectRatio))img.style.aspectRatio=from.style.aspectRatio;
      }else img.style.width='100%';
      // naturalWidth takes precedence over stale metadata in pasted HTML.
      img.addEventListener('load',()=>{if(img.naturalWidth)img.dataset.w=String(img.naturalWidth);},{once:true});
      tasks.push(Promise.resolve().then(async()=>{
        for(const src of sources){
          if(/^data:image\/svg\+xml[;,]/i.test(src)){
            const vector=embeddedVector(src);
            if(vector){try{putBitmap(img,await rasterVector(vector),false);return;}catch{}}
            continue;
          }
          let resolved;
          if(resolveImage){try{resolved=await resolveImage(src,img);}catch{}}
          const final=safeImage(typeof resolved==='string'?resolved:resolved?.src,true) || safeImage(src);
          if(!final)continue;
          if(resolved?.id)img.dataset.assetId=resolved.id;
          if(retainImage?.(img,final))return;
          img.setAttribute('src',final);
          if(/^(blob:|data:)/i.test(final)){
            try{await img.decode();if(img.naturalWidth)img.dataset.w=String(img.naturalWidth);}catch{}
          }
          return;
        }
        warnings.add('有图片缺少可读取的地址，请在素材区添加原图并替换引用。');
        const missing=placeholder('图片待补充'+(alt?' · '+alt:''));missing.dataset.missingImage=alt||'未命名插图';
        const local=sources.map(src=>src.trim()).find(localImageRef);
        if(local)pendingLocalImages.set(missing,{img,src:local});
        replacePreservingRange(img,missing);
      }));
      return img;
    }
    let nodeCount=0;
    function copy(from,depth=0,html=mode==='html') {
      if(++nodeCount>90000||depth>120)throw Error('正文结构过大，请分段导入。');
      if(from.nodeType===3){
        const txt=from.nodeValue;
        if(!html||!/[\\$]/.test(txt)||from.parentElement?.closest('pre,code,kbd'))return document.createTextNode(txt);
        const part=document.createDocumentFragment(),open=/\$|\\[([]/g;
        let start=0,match;
        while((match=open.exec(txt))){
          const found=isEscaped(txt,match.index)?null:mathAt(txt,match.index);if(!found)continue;
          part.append(txt.slice(start,match.index),equation(found.tex,found.display));
          start=open.lastIndex=found.next;
        }
        part.append(txt.slice(start));return part;
      }
      if(from.nodeType!==1)return null;
      const tag=from.localName.toLowerCase();
      if(tag==='input'&&from.type==='checkbox')return document.createTextNode(from.checked?'☑ ':'☐ ');
      if(omit.has(tag)||from.hidden||from.style?.display==='none')return null;
      if(tag==='span'&&from.closest('h1,h2,h3,h4')){
        if(from.hasAttribute('data-heading-number'))return null;
        if(from.hasAttribute('data-heading-badge')){
          const children=document.createDocumentFragment();
          for(const child of from.childNodes){const safe=copy(child,depth+1,html);if(safe)children.append(safe);}
          return children;
        }
      }
      if(from.hasAttribute('data-submission-equation')){
        const core=from.querySelector('[data-formula],[data-mathml],img[data-tex]');
        if(core)return copy(core,depth+1,html);
      }
      if(from.hasAttribute('data-formula') || from.hasAttribute('data-mathml')){
        const display=['true','block'].includes(from.getAttribute('display')) || from.dataset.display==='block';
        const tex=from.getAttribute('data-formula');
        if(tex)return equation(tex,display);
        const xml=from.getAttribute('data-mathml')||'';
        if(xml.length<=20000 && !/<!DOCTYPE|<!ENTITY/i.test(xml)){
          const cleaned=safeMathml(new DOMParser().parseFromString(xml,'application/xml').documentElement);
          if(cleaned)return equation(new XMLSerializer().serializeToString(cleaned),display,'mml');
        }
      }
      if(from.hasAttribute('data-mmif-equation') && /^\d+$/.test(from.getAttribute('data-mmif-equation'))){
        const f=equations[Number(from.dataset.mmifEquation)];if(f)return equation(f.tex,f.display);
      }
      if(tag==='img'){
        // WeChat inserts bare wxw-img siblings after real illustrations.
        if(wechatDraft && from.classList.contains('wxw-img') && from.attributes.length===1)return null;
        return importedImage(from,html);
      }
      if(tag==='math' || from.classList.contains('katex') || from.classList.contains('katex-display')){
        const annotation=from.querySelector('annotation[encoding="application/x-tex"]');
        const display=from.classList.contains('katex-display')||from.getAttribute('display')==='block';
        if(annotation)return equation(annotation.textContent,display);
        const m=tag==='math'?from:from.querySelector('math');
        if(m) return equation(new XMLSerializer().serializeToString(safeMathml(m)),display,'mml');
      }
      if(tag==='svg'){
        const img=document.createElement('img');img.alt=from.querySelector('title')?.textContent||'矢量图';img.style.maxWidth='100%';
        tasks.push(rasterVector(from).then(data=>putBitmap(img,data,false)).catch(()=>{
          warnings.add('有一张矢量图未能转成图片，请添加对应的 PNG 原图。');
          const missing=placeholder('矢量图待补充');missing.dataset.missingImage=img.alt;replacePreservingRange(img,missing);
        }));return img;
      }
      const destTag=contentTags.has(tag)?tag:tag==='font'?'span':blockTags.has(tag)?'section':null;
      const cell=tag==='td'||tag==='th';
      const automatic=automaticTags.has(tag) &&
        (html?hasAutoStyle(from):!from.hasAttribute('style') || cell);
      const authoredHTML=html && !automatic;
      const n=destTag?document.createElement(destTag):document.createDocumentFragment();
      if(destTag){
        decorate(n,destTag,t);
        if(automatic){
          n.dataset.submissionAuto='';
          // 只继承 Markdown 里用冒号明确指定的列对齐，表头默认对齐由新模板决定。
          if(cell && (html?from.hasAttribute('data-column-align'):from.style.textAlign))n.dataset.columnAlign='';
        }
        if(automatic && tag==='p' && from.hasAttribute('data-submission-soft'))n.dataset.submissionSoft='';
        if(t===themes.ximengblue && (tag==='strong'||tag==='b') && from.closest('li,blockquote')){
          n.style.color=t.accent;
          if(from.closest('blockquote'))n.style.fontWeight='650';
        }
        if(t===themes.ximengyellow && (tag==='strong'||tag==='b') && from.closest('h1,h2,h3'))n.style.color='inherit';
        if(tag==='p' && t.quoteParagraph && from.parentElement?.localName==='blockquote')n.style.cssText+=t.quoteParagraph;
        if(authoredHTML){
          const authored=wechatDraft||from.hasAttribute('style');
          if(tag==='p' && ['caption','qa'].includes(from.dataset.submissionPart)){
            n.dataset.submissionPart=from.dataset.submissionPart;
          }
          if(authored && Object.hasOwn(importedBlocks,destTag))n.style.cssText=importedBlocks[destTag];
          importBackground(from,n);
          if(/^h[1-4]$/.test(tag)){
            // Keep the author's safe formatting separate from generated theme
            // styles so switching a converted HTML draft back to “theme” works.
            let original=from;
            if(from.hasAttribute('data-heading-layout')){
              original=document.createElement('span');original.style.cssText=from.dataset.headingLayout.slice(0,3000);
            }
            const clean=document.createElement('span');
            if(authored && !from.hasAttribute('data-heading-layout'))clean.style.cssText='margin:0;padding:0;border:0;';
            importStyle(original,clean);
            n.dataset.headingLayout=from.dataset.headingLayout===titleStyle?titleStyle:clean.style.cssText;
            importStyle(clean,n);
          }else importStyle(from,n);
        }else if(automatic && html){
          if(n.hasAttribute('data-column-align') && /^(left|center|right)$/.test(from.style.textAlign))n.style.textAlign=from.style.textAlign;
        }else if(from.style?.length){
          // markdown-it supplies column alignment as an inline style. Author
          // spans in Markdown use the same allowlist as the HTML editor.
          importStyle(from,n);importBackground(from,n);
        }
        if(['td','th','col','colgroup','table'].includes(tag) && !from.style.width){
          const value=from.getAttribute('width')||'',width=/^\d+(?:\.\d+)?$/.test(value)?value+'px':value;
          if(layoutLength(width))n.style.width=width;
        }
        if(!from.style.textAlign && ['p','div','th','td','caption','h1','h2','h3'].includes(tag)){
          const align=from.getAttribute('align');
          if(/^(left|center|right|justify)$/.test(align))n.style.textAlign=align;
        }
        if(html && (tag==='td'||tag==='th')){
          // Word and WeChat tables use valign on cells and sometimes whole rows.
          const owner=from.closest('[valign]');
          if(owner && ['td','th','tr','thead','tbody','tfoot'].includes(owner.localName) && owner.closest('table')===from.closest('table')){
            const vertical=owner.getAttribute('valign').trim().toLowerCase();
            if(/^(top|middle|bottom|baseline)$/.test(vertical)){
              n.setAttribute('valign',vertical);
              if(!from.style.verticalAlign)n.style.verticalAlign=vertical;
            }
          }
        }
        if(tag==='a'){
          const url=articleLink(from.getAttribute('href'));
          if(url){n.href=url;n.rel='noopener noreferrer';}else n.style.textDecoration='none';
          if(from.title)n.title=from.title;
        }
        for(const attr of tag==='td'||tag==='th'?['colspan','rowspan']:tag==='col'||tag==='colgroup'?['span']:[]){
          const val=from.getAttribute(attr);if(val&&/^\d{1,4}$/.test(val)&&Number(val)>0)n.setAttribute(attr,val);
        }
        if(tag==='ol'||tag==='li'){
          const attr=tag==='ol'?'start':'value',val=from.getAttribute(attr);
          if(val!==null && /^-?\d{1,9}$/.test(val))n.setAttribute(attr,val);
          if(tag==='ol' && from.hasAttribute('reversed'))n.setAttribute('reversed','');
        }
        if(tag==='code'&&from.parentElement?.localName==='pre'){
          n.style.cssText='font:inherit;color:inherit;background:transparent;padding:0;white-space:inherit;';
          if(authoredHTML)importStyle(from,n);
          const lang=from.dataset.codeLanguage||from.className.match(/\blanguage-([\w+#.-]+)/i)?.[1];
          if(lang&&/^[\w+#.-]{1,60}$/.test(lang))n.dataset.codeLanguage=lang;
        }
      }
      for(const child of from.childNodes){const safe=copy(child,depth+1,html);if(safe)n.append(safe);}
      if(!authoredHTML && t.blocks && tag==='blockquote' && n.lastElementChild?.localName==='p'){
        n.lastElementChild.style.marginBottom='0';
      }
      if(!authoredHTML && t.rowLabels && tag==='table'){
        for(const tableBody of n.tBodies){
          for(const row of tableBody.rows){
            const cell=row.cells[0];
            if(cell && cell.colSpan===1 && row.cells.length>1){
              cell.style.fontWeight='700';cell.style.backgroundColor=t.pale;
            }
          }
        }
      }
      if(!authoredHTML && t.stripeRows && tag==='table'){
        for(const tableBody of n.tBodies){
          for(let i=0;i<tableBody.rows.length;i+=2){
            for(const cell of tableBody.rows[i].cells)if(!cell.style.backgroundColor)cell.style.backgroundColor=t.stripeRows;
          }
        }
      }
      if(!authoredHTML && t.comparisonColumns && tag==='table' && Array.from(n.rows).every(row=>row.cells.length===2)){
        for(const tableBody of n.tBodies){
          for(const row of tableBody.rows){
            row.cells[0].style.backgroundColor=t.comparisonColumns[0];
            row.cells[1].style.backgroundColor=t.comparisonColumns[1];
          }
        }
      }
      return n;
    }
    const sourceHeadings=new WeakMap();
    let unaligned=false;
    for(const child of input.childNodes){
      if(child.nodeType===8)continue;
      const range=sourceRanges.get(child);
      let safe=copy(child,0,mode==='html'||Boolean(range?.html));if(!safe)continue;
      if(safe.nodeName==='P' && safe.hasAttribute('data-submission-auto')){
        const label=safe.firstChild;
        const field=label?.matches?.('strong,b') &&
          (/[:：]$/.test(label.textContent.trim()) || /^\s*[:：]/.test(label.nextSibling?.textContent||''));
        // Override inherited editor indentation for labels, including the first row.
        if(field)safe.style.textIndent='0';
        else if(t.paragraphIndent && safe.textContent.trim())safe.style.textIndent=t.paragraphIndent;
        if(t.frameImageParagraphs && !safe.textContent.trim() && safe.querySelector('img')){
          decorate(safe,'figure',t);
        }
        if(t===themes.ximengblue && body.lastElementChild?.querySelector('img') && !body.lastElementChild.textContent.trim() &&
            /^(图|fig)/i.test(captionLead.exec(safe.textContent.trim())?.[1]||'')){
          decorate(safe,'figcaption',t);
        }
      }
      if(range?.heading!==undefined)sourceHeadings.set(safe,range.heading);
      // 长内嵌图片与 HTML 混排时，题注仍需行号定位，但不向滚动对齐逻辑暴露这些临时行号。
      if(range && !range.align && !range.html && (safe.nodeName==='P'||safe.nodeName==='TABLE')){
        unaligned=true;
        safe.dataset.sourceStart=String(range.start);safe.dataset.sourceEnd=String(range.end);
      }else if(range?.align && (safe.nodeType===1 || safe.textContent.trim())){
        if(safe.nodeType!==1){const wrapper=document.createElement('span');wrapper.append(safe);safe=wrapper;}
        safe.dataset.sourceStart=String(range.start);safe.dataset.sourceEnd=String(range.end);
      }
      body.append(safe);
    }
    // Older HTML drafts can already contain pretty-print whitespace after a
    // break. Preserve intentional spacing in code and preformatted passages.
    for(const br of body.querySelectorAll('br')){
      const next=br.nextSibling;
      if(next?.nodeType!==3 || !/^[ \t]*\n/.test(next.data) || br.closest('pre,code,kbd'))continue;
      const space=br.closest('[style*="white-space"]')?.style.whiteSpace;
      if(space && space!=='normal')continue;
      next.data=next.data.replace(/^[ \t\r\n]+/,'');
      if(!next.data)next.remove();
    }
    if(mode==='html')groupLooseHtmlFields(body);
    // A standalone export stores its title outside the editable body.
    const priorTitle=mode==='html'?standaloneArticle(fragment)?.querySelector(':scope > [data-submission-meta] > h1'):null;
    if(title && priorTitle?.parentElement.hasAttribute('style')){
      // 题头色带、内边距和顶线属于外层标题栏，仍按普通来稿的样式白名单读取。
      importStyle(priorTitle.parentElement,article.firstElementChild);
      importBackground(priorTitle.parentElement,article.firstElementChild);
    }
    if(title && priorTitle){
      // 只替换标题文字。旧标题中的链接和公式不应套用到新题目上，外层排版照常过滤并保留。
      const renamed=priorTitle.textContent.trim()!==title.trim();
      const heading=copy(renamed?priorTitle.cloneNode(false):priorTitle);
      if(heading && renamed)heading.textContent=title;
      if(heading)article.firstElementChild.replaceChildren(heading);
      if(input.hasAttribute('data-source-has-title'))body.dataset.sourceHasTitle='';
    }
    await Promise.all(tasks);
    let sourceTitle='';
    if(title){
      // Pasted WeChat and exported HTML often have transparent section wrappers.
      // Only remove a heading if it is the first meaningful node in the body.
      let first=body;
      while(first && /^(SECTION|ARTICLE|DIV)$/.test(first.tagName))
        first=[...first.childNodes].find(n=>n.nodeType===1 || n.textContent.trim());
      const heading=sourceHeadings.get(first),label=title.trim();
      const firstTitle=first?.nodeName==='H1'?first.textContent.trim():'';
      const matches=firstTitle===label || (heading && (heading.content.trim()===label||headingText(heading)===label)) ||
        (mode==='html' && window.markdownit && /[*_`$\[]/.test(label) && headingText(parser().parseInline(label,{equations:[]})[0])===firstTitle);
      if(first?.nodeName==='H1' && (matches || firstTitle && firstTitle===meta?.sourceTitles?.[mode])){
        sourceTitle=firstTitle;
        body.dataset.sourceHasTitle=matches?'':'renamed';
        if(!matches)first.textContent=title;
        const metaHeading=article.querySelector('[data-submission-meta] h1');
        if(first.hasAttribute('data-source-start')){
          metaHeading.dataset.sourceStart=first.dataset.sourceStart;metaHeading.dataset.sourceEnd=first.dataset.sourceEnd;
        }
        if(mode==='html'||!heading){
          const frame=first.parentElement;
          // 片段里只有标题的 section 随标题一起移出，正文共用的容器留在原处。
          if(frame!==body && frame.localName==='section' && frame.childElementCount===1 &&
             frame.textContent.trim()===first.textContent.trim()){
            frame.dataset.submissionMeta='';
            metaHeading.parentElement.replaceWith(frame);
          }else metaHeading.replaceWith(first);
        }else{
          metaHeading.replaceChildren();
          while(first.firstChild)metaHeading.append(first.firstChild);
          first.remove();
        }
      }
      // 正文里的一级标题上方需要留白，提升为文章题目后只沿用作者明确设置的间距。
      const headline=article.querySelector('[data-submission-meta] > h1');
      if(headline && !headline.dataset.headingLayout){
        headline.style.cssText+=';'+titleStyle;
        headline.dataset.headingLayout=titleStyle;
      }
    }
    if(mode==='html' && Object.values(settings.body).some(v=>v!=='theme'))inheritType(body,settings.body,true);
    if(t.headings && body.firstElementChild?.matches('h2,h3') && !body.firstElementChild.dataset.headingLayout){
      body.firstElementChild.style.marginTop='0';
    }
    styleHeadings(article,t,settings);
    styleBlocks(body,t,settings,mode,String(source));
    if(unaligned||fromMarkdown)for(const node of article.querySelectorAll('[data-source-start]')){
      node.removeAttribute('data-source-start');node.removeAttribute('data-source-end');
    }
    return {element:article,title,sourceTitle,warnings:[...warnings],retryMath};
  }
  function hasBodyBox(style){
    return Boolean(style.padding || style.margin || style.border || style.backgroundColor ||
      style.backgroundImage && style.backgroundImage!=='none');
  }
  function toEditableBody(article,{includeTitle=false}={}) {
    // Create source markup in an inert document; relative paths must never be
    // fetched from the site just because the author changed the source format.
    const doc=document.createElement('template').content.ownerDocument;
    function editableClone(source){
      const clone=doc.importNode(source,true);
      const placeholders=[clone,...clone.querySelectorAll('[data-missing-image]')];
      [source,...source.querySelectorAll('[data-missing-image]')].forEach((node,i)=>{
        const ref=pendingLocalImages.get(node);if(!ref)return;
        if(ref.background){
          // Restore only on the inert copy so the live preview cannot request
          // the author's relative image path from the website.
          placeholders[i].style.backgroundImage='url('+JSON.stringify(ref.background)+')';
          placeholders[i].removeAttribute('data-missing-image');
          return;
        }
        const image=doc.importNode(ref.img,false);image.setAttribute('src',ref.src);
        placeholders[i].replaceWith(image);
      });
      return clone;
    }
    const body=editableClone(article.querySelector('[data-submission-body]')||article);
    const first=article.querySelector(':scope > [data-submission-meta] > h1');
    if(first && (includeTitle || body.hasAttribute('data-source-has-title') || first.parentElement.style.length || hasTitleStyle(first)))
      body.prepend(editableClone(first.parentElement.style.length?first.parentElement:first));
    for(const number of body.querySelectorAll('[data-heading-number]'))number.remove();
    for(const node of [body,...body.querySelectorAll('[data-source-start],[data-source-end],[style*="--sub-align-offset"]')]){
      node.removeAttribute('data-source-start');node.removeAttribute('data-source-end');node.style?.removeProperty('--sub-align-offset');
    }
    // The editor uses the returned body's innerHTML. Keep the imported
    // body's box inside that fragment when translating between formats.
    if(body.hasAttribute('data-submission-body') && hasBodyBox(body.style)){
      const wrapper=doc.createElement('section');wrapper.style.cssText=body.style.cssText;
      while(body.firstChild)wrapper.append(body.firstChild);
      body.append(wrapper);body.removeAttribute('style');
    }
    for(const node of body.querySelectorAll('[data-keep-next],[data-keep-block]')){
      node.removeAttribute('data-keep-next');node.removeAttribute('data-keep-block');
    }
    recordTemplateStyles(body);
    return body;
  }

  const escapeMd=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\\[\]*_`~$])/g,'\\$1').replace(/^(\s*)([#>])/gm,'$1\\$2').replace(/^(\s*)([-+])(?=\s)/gm,'$1\\$2').replace(/^(\s*\d{1,9})([.)])(?=\s)/gm,'$1\\$2').replace(/^(\s*)([-=])(?=\2+(?:\s|$))/gm,'$1\\$2');
  const fenced=(s,ch='`')=>ch.repeat(Math.max(3,...[...s.matchAll(ch==='~'?/~+/g:/`+/g)].map(m=>m[0].length+1)));
  const target=url=>'<'+url.replace(/</g,'%3C').replace(/>/g,'%3E').replace(/[\r\n]/g,'')+'>';
  const linkTitle=n=>n.title?' "'+n.title.replace(/&/g,'&amp;').replace(/(["\\])/g,'\\$1').replace(/[\r\n]+/g,' ')+'"':'';
  function toMarkdown(root,{includeHeadingNumbers=false}={}) {
    const children=n=>[...n.childNodes].map(convert).join('');
    const block=s=>s.trim()?'\n\n'+s.trim()+'\n\n':'';
    // Pipe tables and ordinary list syntax cannot encode merged cells,
    // captions, or every nesting pattern found in rich-text editors.
    function portableHtml(node){
      const clone=node.cloneNode(true);
      for(const el of [clone,...clone.querySelectorAll('[data-source-start],[data-source-end],[style*="--sub-align-offset"]')]){
        el.removeAttribute('data-source-start');el.removeAttribute('data-source-end');el.style.removeProperty('--sub-align-offset');
      }
      // 便携 Markdown 不需要编辑器的样式来源和打印分页标记。
      const privateAttrs=['data-source-ink','data-submission-auto','data-submission-soft','data-column-align','data-keep-next','data-keep-block'];
      for(const el of [clone,...clone.querySelectorAll(privateAttrs.map(name=>'['+name+']').join(','))]){
        for(const name of privateAttrs)el.removeAttribute(name);
      }
      // An empty source line terminates a raw HTML block in CommonMark.
      return clone.outerHTML.replace(/\r\n?|\n/g,'&#10;');
    }
    const htmlBlock=node=>block(portableHtml(node));
    // 行内 HTML 的文字仍会被 Markdown 解析，保留外层样式并转义内部的字面符号。
    function inlineHtml(node){
      const close='</'+node.localName+'>';
      const start=node.localName==='span' ? portableHtml(node.cloneNode(false)).slice(0,-close.length) : '<'+node.localName+'>';
      return start+children(node).replace(/  \n/g,'<br>')+close;
    }
    function ordinaryList(root){
      for(const list of [root,...root.querySelectorAll('ol,ul')]){
        if(list.hasAttribute('reversed') || (list.tagName==='OL' && list.start<0))return false;
        for(const child of list.childNodes){
          if(child.nodeType===3 && !child.textContent.trim())continue;
          if(child.nodeName!=='LI'||child.hasAttribute('value'))return false;
          let nested=false;
          for(const n of child.childNodes){
            if(n.nodeName==='UL'||n.nodeName==='OL')nested=true;
            else if(nested && (n.nodeType===1||n.textContent.trim()))return false;
          }
        }
      }
      return true;
    }
    function list(node,indent=''){
      const ordered=node.tagName==='OL',start=node.hasAttribute('start')?Number(node.getAttribute('start')):1,lines=[];
      [...node.children].filter(c=>c.tagName==='LI').forEach((item,i)=>{
        const prefix=ordered?(start+i)+'. ':'- ',pad=indent+' '.repeat(prefix.length);
        let body='',nested=[];
        for(const child of item.childNodes){
          if(child.nodeType===1 && /^(OL|UL)$/.test(child.tagName))nested.push(list(child,pad));
          else body+=convert(child);
        }
        lines.push(indent+prefix+body.trim().replace(/^☐ /,'[ ] ').replace(/^☑ /,'[x] ').replace(/\n/g,'\n'+pad),...nested);
      });
      return lines.join('\n');
    }
    function convert(n){
      if(n.nodeType===3)return escapeMd(n.textContent.replace(/[\t\n\r ]+/g,' '));
      if(n.nodeType!==1)return '';
      const tag=n.tagName.toLowerCase(),text=n.textContent;
      if(n.hasAttribute('data-heading-number'))return includeHeadingNumbers?text:'';
      if(n.hasAttribute('data-heading-badge'))return children(n);
      if(n.hasAttribute('data-formula')||n.hasAttribute('data-tex')){
        const tex=n.getAttribute('data-formula')??n.getAttribute('data-tex');
        return n.getAttribute('display')==='true'||n.dataset.display==='block'?block('$$\n'+tex+'\n$$'):'$'+tex+'$';
      }
      if(n.hasAttribute('data-mathml'))return n.getAttribute('data-mathml');
      // Markdown's emphasis and link syntax cannot carry an author's ink.
      // Keep the semantic wrapper and let nested text, formulae and images
      // use their normal Markdown conversion.
      if(inkTags.has(tag) && n.dataset.sourceInk){
        const shell=document.createElement(tag);
        for(const prop of ['color','background-color']){
          const color=n.style.getPropertyValue(prop);
          if(n.dataset.sourceInk.split(' ').includes(prop) && safeColor(color))shell.style.setProperty(prop,color);
        }
        if(tag==='a'){
          if(n.hasAttribute('href'))shell.setAttribute('href',n.getAttribute('href'));
          if(n.title)shell.title=n.title;
        }
        const close='</'+tag+'>';
        return shell.outerHTML.slice(0,-close.length)+children(n)+close;
      }
      if(tag==='img'){
        const src=n.getAttribute('src');if(!src)return escapeMd(n.alt||'');
        if(n.style.width!=='100%' || n.style.aspectRatio)return portableHtml(n);
        return '!['+escapeMd(n.alt||'')+']('+target(src)+linkTitle(n)+')';
      }
      if(/^h[1-6]$/.test(tag)){
        // 普通标题仍用 #。作者单独设置过的标题用内嵌 HTML 保留字号和字距。
        if(tag==='h1' && hasTitleStyle(n) && !includeHeadingNumbers)return htmlBlock(n);
        // 标题只能占一行，末尾空格后的井号会被当作 Markdown 标题结束符。
        const title=children(n).trim().replace(/  \n/g,'<br>').replace(/ (#+)$/,' \\$1');
        return block('#'.repeat(+tag[1])+' '+title);
      }
      if(tag==='br')return '  \n';
      if(tag==='hr')return block('---');
      if(tag==='pre'){
        // Rich-text editors often encode a code line break as <br>. The
        // ordinary textContent of a pre silently joins those lines together.
        let code=text;
        if(n.querySelector('br')){
          const copy=n.cloneNode(true);
          for(const br of copy.querySelectorAll('br'))br.replaceWith('\n');
          code=copy.textContent;
        }
        const raw=code.replace(/\n$/,''),mark=fenced(raw);
        return block(mark+(n.querySelector('code')?.dataset.codeLanguage||'')+'\n'+raw+'\n'+mark);
      }
      if(tag==='code'||tag==='kbd'){
        if(!text&&!n.childElementCount)return '';
        // 相邻代码的反引号会连成一串，也不能用普通代码分隔符表达显式换行。
        if(n.previousSibling?.matches?.('code,kbd')||n.nextSibling?.matches?.('code,kbd')||n.querySelector('br'))return inlineHtml(n);
        const mark='`'.repeat(Math.max(1,...[...text.matchAll(/`+/g)].map(m=>m[0].length+1)));
        const padded=/^`|`$|^ .* $/.test(text)&&text.trim()?' '+text+' ':text;return mark+padded+mark;
      }
      // 模板的居中、右对齐和图框不应将整段原文固化成 HTML，否则行内公式会退化成位图引用。
      if(['p','div','section','figure'].includes(tag) && !n.hasAttribute('data-submission-auto')){
        const style=n.style;
        const keepsLayout=style.backgroundImage && style.backgroundImage!=='none' || style.display.endsWith('flex') ||
          style.width && style.width!=='100%' && n.querySelector('img:not([data-tex],[data-mathml])');
        if(keepsLayout || tag==='section' && hasBodyBox(style) || /^(center|right)$/.test(style.textAlign) || /^(pre-line|pre-wrap|break-spaces)$/.test(style.whiteSpace) ||
            (!text.trim() && n.querySelector('br')))return htmlBlock(n);
      }
      if(tag==='span' && (n.style.fontWeight || n.style.fontStyle || n.style.fontSize || n.style.fontFamily ||
          n.style.whiteSpace || n.style.color || n.style.backgroundColor || n.style.textDecorationLine))
        return n.childElementCount||n.style.whiteSpace ? portableHtml(n) : inlineHtml(n);
      if(tag==='table'){
        const rows=[...n.rows];if(!rows.length)return htmlBlock(n);
        const header=[...rows[0].cells],align=header.map(c=>c.style.textAlign);
        const simple=header.length && header.every(c=>c.tagName==='TH') &&
          !n.querySelector('caption,colgroup,tfoot,table,[colspan],[rowspan],[valign],li,pre') &&
          rows.every((r,i)=>r.cells.length===header.length && [...r.cells].every((c,j)=>
            i===0 || c.tagName==='TD' && (!c.style.textAlign || c.style.textAlign===align[j])));
        if(!simple)return htmlBlock(n);
        const line=r=>'| '+r.join(' | ')+' |';
        const values=r=>[...r.cells].map(c=>children(c).trim().replace(/\|/g,'\\|').replace(/\s*\n+\s*/g,'<br>'));
        const separator=align.map(v=>v==='right'?'---:':v==='center'?':---:':v==='left'?':---':'---');
        return block([line(values(rows[0])),line(separator),...rows.slice(1).map(r=>line(values(r)))].join('\n'));
      }
      if(tag==='ol'||tag==='ul')return ordinaryList(n)?block(list(n)):htmlBlock(n);
      const inside=children(n);
      if(tag==='blockquote')return block(inside.trim().split('\n').map(line=>'> '+line).join('\n'));
      const mark={strong:'**',b:'**',em:'*',i:'*',s:'~~',del:'~~'}[tag];
      if(mark){
        if(!inside)return '';
        // Adjacent runs and edge spaces can turn delimiters into literal text.
        // A label ending in punctuation before a word (e.g. 标题：English)
        // also fails CommonMark's right-flanking delimiter rule.
        const punct=/[\p{P}\p{S}]/u,word=/[\p{L}\p{N}]/u;
        const ambiguous=punct.test(inside.at(-1)||'') && word.test(n.nextSibling?.textContent?.[0]||'') ||
          punct.test(inside[0]||'') && word.test(n.previousSibling?.textContent?.at(-1)||'');
        if(ambiguous||/^\s|\s$/.test(inside)||n.previousSibling?.matches?.('strong,b,em,i,s,del')||n.nextSibling?.matches?.('strong,b,em,i,s,del'))return portableHtml(n);
        return mark+inside+mark;
      }
      if(['sup','sub','u','mark'].includes(tag))return '<'+tag+'>'+inside+'</'+tag+'>';
      if(tag==='a'&&n.getAttribute('href'))return '['+inside+']('+target(n.getAttribute('href'))+linkTitle(n)+')';
      return blockTags.has(tag)||tag==='caption'?block(inside):inside;
    }
    const text=children(root);
    // Keep whitespace inside fenced code and multiline equations.
    let fence='',math=false,empty=0;
    return text.split('\n').filter(line=>{
      if(!math && /^\s*(`{3,}|~{3,})/.test(line)){
        const mark=line.trim().match(/^(`{3,}|~{3,})/)[1];if(!fence)fence=mark;else if(mark[0]===fence[0] && mark.length>=fence.length)fence='';
        empty=0;return true;
      }
      if(!fence&&line.trim()==='$$')math=!math;
      if(math||fence||line.trim()){empty=0;return true;}
      return ++empty<=1;
    }).join('\n').trim()+'\n';
  }
  // Preview and rich clipboard retain scalable outlines. Rasterization is used
  // for offline image assets and the explicit image-copy fallback only.
  // 导出使用离线副本，不能依赖页面的计算样式。沿祖先取公式实际继承的行内字色。
  function formulaInk(node) {
    for(let n=node;n;n=n.parentElement){
      const color=n.style?.color;
      if(color && !/^(inherit|currentcolor|unset|initial|revert)$/i.test(color))return color;
    }
    return '#1e2634';
  }
  async function formulaBitmap(node,ink=formulaInk(node)) {
    const svg=node.querySelector('svg');
    if(!svg)throw Error('未找到可转换的公式，请重新预览。');
    try{return await pixels(svg,ink);}
    catch{throw Error('当前浏览器未能生成公式图片，请刷新后再试。');}
  }
  async function prepareFormulas(article,{format='wechat',imageUrls={}}={}) {
    const bitmaps=new Map();
    for(const node of article.querySelectorAll('[data-formula],[data-mathml]')){
      const svg=node.querySelector('svg');
      if(!svg)continue;
      const tex=node.getAttribute('data-formula'),display=node.getAttribute('display')==='true';
      const mapped=wechatImageUrl(tex && imageUrls[tex]);
      const ink=formulaInk(node);
      if(format==='wechat'&&!mapped){
        svg.style.color=ink;
        continue;
      }
      const img=article.ownerDocument.createElement('img');
      if(format==='wechat'){
        img.setAttribute('src',mapped);img.style.cssText=svg.style.cssText;
      } else {
        // 同一篇稿件只栅格化一次相同排版的公式，区分颜色、行内/独立与 TeX/MathML。
        const id=[display,ink,tex===null?'mathml':'tex',tex??node.dataset.mathml].join('\0');
        if(!bitmaps.has(id))bitmaps.set(id,await formulaBitmap(node,ink));
        putBitmap(img,bitmaps.get(id),display);
        if(svg.style.verticalAlign)img.style.verticalAlign=svg.style.verticalAlign;
      }
      img.alt=tex||node.querySelector('svg').getAttribute('aria-label')||'数学公式';
      if(tex!==null)img.dataset.tex=tex;else img.dataset.mathml=node.dataset.mathml;
      img.dataset.display=display?'block':'inline';
      node.replaceWith(img);
    }
  }
  window.SubmissionRender={defaultTheme,render,articleLink,linkSelection,fieldLabel,fieldPrefix,paperFieldLists,isResourceLinkLabel:value=>resourceLabel.test(value),canMarkSelection,looksLikeHtml,manuscriptTitle,toMarkdown,toEditableBody,layoutFromHtml,formulaBitmap,prepareFormulas,wechatImageUrl,backgroundUrl,singleBackgroundUrl,normalizeHeadingStyles,paperPaint,themeDefaults,recordTemplateStyles};
})();
