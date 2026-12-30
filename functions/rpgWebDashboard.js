const PAGES = Object.freeze({
    inicio: "Início",
    catalogo: "Catálogo",
    equipe: "Minha equipe",
    batalhas: "Batalhar"
});
const PAGE_ICONS = Object.freeze({
    inicio: "⌂",
    catalogo: "▤",
    equipe: "♟",
    batalhas: "⚔"
});
const GAME_STYLES = `
:root{font-family:Inter,"Segoe UI",Arial,sans-serif;color-scheme:dark;--ink:#f7f4ff;--muted:#aaa4bd;--line:#ffffff16;--purple:#a879ff;--violet:#7557ef;--pink:#e18bff;--mint:#78e3bf;--gold:#ffd37f;--red:#ff8b9b;background:#0a0812}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;color:var(--ink);background:radial-gradient(ellipse at 75% -8%,#613a8d44,transparent 38%),radial-gradient(ellipse at 10% 12%,#4132a733,transparent 34%),#0a0812}
a{color:inherit}button{font:inherit}
.shell{width:min(1440px,100%);margin:0 auto;padding:18px clamp(14px,3vw,42px) 48px}
.topbar{position:sticky;top:10px;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 16px;border:1px solid #ffffff19;border-radius:17px;background:#151321ed;backdrop-filter:blur(16px);box-shadow:0 12px 38px #05040a88}
.brand{display:flex;align-items:center;gap:11px;color:#fff;text-decoration:none;font-weight:850}
.brand-mark{display:grid;width:40px;height:40px;place-items:center;border:1px solid #ffffff33;border-radius:13px;background:linear-gradient(145deg,#d14bea,#7957ef);box-shadow:0 7px 22px #8a64ff55;font-size:20px}
.brand small{display:block;margin-top:3px;color:#b5abc9;font-size:9px;letter-spacing:.15em}
.top-actions{display:flex;align-items:center;gap:14px;color:#ddd5eb;font-size:12px}
.group-badge{display:grid;grid-template-columns:9px auto;align-items:center;column-gap:8px;max-width:min(36vw,260px);padding:7px 11px;border:1px solid #b48dff3d;border-radius:11px;background:#9c70ff12;color:#f0e8ff;font-size:12px;font-weight:750}
.group-badge i,.context-chip i{width:7px;height:7px;border-radius:50%;background:#79e3bc;box-shadow:0 0 10px #79e3bc88}
.group-badge small{grid-column:2;color:#aaa0bd;font-size:9px;font-weight:650}
.rpg-primary-nav{display:flex;flex:1;align-items:center;justify-content:center;gap:6px;min-width:0}
.rpg-primary-link{display:inline-flex;flex:none;align-items:center;justify-content:center;gap:7px;min-height:39px;padding:8px 12px;border:1px solid transparent;border-radius:10px;color:#bdb5ce;text-decoration:none;font-size:12px;font-weight:800;transition:background .18s ease,border-color .18s ease,color .18s ease}
.rpg-primary-link>span{color:#d39cff;font-size:15px}
.rpg-primary-link:hover{border-color:#bc8dff66;background:#a879ff14;color:#fff}
.rpg-primary-link.active{border-color:#d15beb70;background:linear-gradient(120deg,#c744e82c,#a43bc722);color:#fff;box-shadow:0 5px 18px #a43bc71c}
.group-status{display:flex;align-items:center;gap:8px;min-height:28px;margin:0 2px 14px;color:#a89dbb;font-size:11px}
.group-status[hidden]{display:none}
.group-status:before{width:6px;height:6px;border-radius:50%;background:#79e3bc;content:""}
.group-status.error{color:#ffabb7}
.group-status.error:before{background:#ff8499}
.button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;padding:10px 14px;border:1px solid #ffffff20;border-radius:11px;background:#ffffff08;color:#f8f4ff;text-decoration:none;font-size:12px;font-weight:800;cursor:pointer;transition:transform .18s ease,border-color .18s ease,background .18s ease}
.button:hover{transform:translateY(-1px);border-color:#d5a5ff88;background:#a77cff16}
.button.primary{border-color:#d15beb66;background:linear-gradient(120deg,#c744e8,#8c5cff);box-shadow:0 8px 22px #815fff33}
.button.secondary{border-color:#53d8b055;background:linear-gradient(120deg,#28bd9b30,#7957ef22);color:#c6ffeb}
.button.danger{border-color:#ff849955;background:#ff849911;color:#ffb1be}
.button:disabled{opacity:.5;cursor:not-allowed;transform:none}
.eyebrow{display:inline-flex;align-items:center;gap:7px;color:#d994ff;font-size:10px;font-weight:850;letter-spacing:.14em}
.game-hero{position:relative;display:flex;align-items:center;justify-content:space-between;gap:30px;min-height:230px;overflow:hidden;margin:12px 0 18px;padding:clamp(24px,4vw,48px);border:1px solid #cf70ff3f;border-radius:24px;background:radial-gradient(ellipse at 83% 30%,#d153fb2b,transparent 28%),radial-gradient(ellipse at 12% 110%,#6a4df133,transparent 45%),linear-gradient(115deg,#23172f,#161426 58%,#211635);box-shadow:0 20px 70px #0805108c}
.game-hero:after{position:absolute;right:20%;bottom:-100px;width:220px;height:220px;border:1px solid #ffffff12;border-radius:50%;box-shadow:0 0 0 35px #ffffff07,0 0 0 70px #ffffff04;content:"";pointer-events:none}
.game-hero-copy{position:relative;z-index:1;max-width:740px}
.game-hero h1{margin:12px 0 8px;font-size:clamp(28px,4vw,48px);line-height:1.08;letter-spacing:-.04em}
.game-hero h1 span{color:#dfa4ff}
.game-hero p,.page-heading p{margin:0;color:#c5bbd4;font-size:14px;line-height:1.65}
.hero-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:21px}
.hero-emblem{position:relative;z-index:1;display:grid;flex:none;width:174px;height:174px;align-content:center;justify-items:center;border:1px solid #e29bff55;border-radius:50%;background:radial-gradient(circle,#d15beb25 0,#a879ff0d 55%,transparent 70%);box-shadow:0 0 0 14px #ffffff04,0 0 55px #b849e632;text-align:center}
.hero-emblem span{color:#e5b6ff;font-size:46px;text-shadow:0 0 26px #e5b6ff}
.hero-emblem strong{margin-top:5px;font-size:14px;letter-spacing:.22em}
.hero-emblem small{margin-top:5px;color:#a99dbb;font-size:8px;letter-spacing:.24em}
.home-dashboard{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(320px,.9fr);align-items:start;gap:15px}
.panel{min-width:0;padding:clamp(17px,2vw,24px);border:1px solid #ffffff16;border-radius:18px;background:linear-gradient(145deg,#1b1727ed,#12111cf5);box-shadow:0 13px 36px #05040a55}
.player-overview{grid-column:1/-1}
.section-title{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
.section-title h2,.panel h2{margin:5px 0 0;font-size:19px;letter-spacing:-.02em}
.context-chip{display:inline-flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid #79e3bc3d;border-radius:999px;background:#79e3bc0e;color:#baf7dd;font-size:10px;font-weight:800}
.player-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.game-stat{display:flex;align-items:center;gap:11px;min-height:76px;padding:13px;border:1px solid #ffffff12;border-radius:14px;background:linear-gradient(135deg,#ffffff08,#ffffff03)}
.game-stat-icon{display:grid;width:38px;height:38px;flex:none;place-items:center;border:1px solid #d15beb35;border-radius:12px;background:#c744e815;color:#e3b2ff;font-size:17px}
.game-stat-copy{display:grid;gap:4px;min-width:0}
.game-stat-copy small{color:#a89dbb;font-size:10px}
.game-stat-copy strong{overflow-wrap:anywhere;color:#f5eefe;font-size:17px}
.party-preview{display:grid;gap:9px}
.party-member{display:grid;grid-template-columns:54px minmax(0,1fr) auto;align-items:center;gap:11px;min-width:0;padding:9px;border:1px solid #ffffff12;border-radius:13px;background:#ffffff05}
.party-member img{width:54px;height:60px;border-radius:9px;background:#28213a;object-fit:cover}
.party-member h3{margin:0;font-size:13px}
.party-member p{margin:4px 0 0;color:#aaa0bd;font-size:10px}
.party-level{padding:5px 7px;border:1px solid #d15beb38;border-radius:8px;background:#c744e812;color:#e8c4ff;font-size:10px;font-weight:800}
.text-link{color:#d9b4ff;font-size:11px;font-weight:800;text-decoration:none}
.text-link:hover{text-decoration:underline}
.quick-panel{background:radial-gradient(ellipse at top right,#c744e81a,transparent 48%),linear-gradient(145deg,#1b1727ed,#12111cf5)}
.next-adventure{display:flex;align-items:flex-start;gap:11px;margin:13px 0;padding:14px;border:1px solid #d15beb35;border-radius:13px;background:#c744e80c}
.next-adventure-icon{display:grid;width:34px;height:34px;flex:none;place-items:center;border-radius:10px;background:#c744e81c;color:#e7b5ff}
.next-adventure strong{display:block;font-size:13px}
.next-adventure p{margin:5px 0 0;color:#b5abc5;font-size:11px;line-height:1.5}
.quick-links{display:grid;gap:8px;margin-top:12px}
.quick-links a{display:flex;align-items:center;gap:9px;padding:10px 11px;border:1px solid #ffffff12;border-radius:10px;background:#ffffff05;color:#e4d9f0;text-decoration:none;font-size:11px;font-weight:750}
.quick-links a:hover{border-color:#c879ed66;background:#c744e812}
.quick-links a span{color:#d991ff;font-size:15px}
.loading-card,.empty-state{display:grid;place-items:center;min-height:88px;padding:20px;border:1px dashed #ffffff25;border-radius:13px;color:#aaa0bd;font-size:12px;text-align:center}
.page-heading{margin:15px 0 17px;padding:24px 27px;border:1px solid #d15beb35;border-radius:19px;background:radial-gradient(ellipse at 90% 10%,#c744e81b,transparent 42%),linear-gradient(115deg,#21182e,#141321)}
.page-heading h1{margin:7px 0;font-size:clamp(27px,4vw,38px);letter-spacing:-.035em}
.page-heading p{font-size:13px}
.catalog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(235px,1fr));align-items:stretch;gap:14px}
.catalog-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 14px;padding:13px 15px;border:1px solid #ffffff15;border-radius:15px;background:linear-gradient(120deg,#1b1727eF,#13111cf5)}
.catalog-toolbar-copy{display:grid;gap:4px}
.catalog-toolbar-copy strong{font-size:13px}
.catalog-filter{display:grid;grid-template-columns:auto minmax(170px,260px);align-items:center;gap:10px;color:#b9aec9;font-size:11px;font-weight:750}
.catalog-filter select{width:100%;min-height:40px;padding:8px 11px;border:1px solid #b98aff55;border-radius:10px;background:#171321;color:#f6eeff;font:inherit;cursor:pointer}
.catalog-filter select:focus-visible{outline:2px solid #d990ff;outline-offset:2px}
.catalog-count{color:#a99fba;font-size:10px;white-space:nowrap}
.character-card{overflow:hidden;min-width:0;border:1px solid #ffffff17;border-radius:17px;background:linear-gradient(155deg,#211b2e,#12111b);box-shadow:0 10px 26px #05040a55;animation:card-in .25s ease both;transition:transform .18s ease,border-color .18s ease}
.character-card:hover{transform:translateY(-3px);border-color:#d15beb66}
.character-art{position:relative;display:grid;min-height:220px;place-items:center;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#905be94d,#221b36 70%)}
.character-art:after{position:absolute;inset:auto 0 0;height:35%;background:linear-gradient(transparent,#15121d);content:"";pointer-events:none}
.character-art img{width:100%;height:250px;object-fit:cover;object-position:center 25%}
.rarity{position:absolute;top:11px;left:11px;z-index:1;padding:6px 9px;border:1px solid #e5b4ff4c;border-radius:999px;background:#140f20db;color:#efd5ff;font-size:9px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;backdrop-filter:blur(8px)}
.placeholder{color:#d995ff;font-size:34px}
.character-copy{padding:14px}
.character-copy h3{margin:0;font-size:15px}
.character-copy>p{margin:5px 0 12px;color:#a99fba;font-size:10px}
.stat-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.stat{display:grid;gap:3px;padding:8px 5px;border:1px solid #ffffff0e;border-radius:9px;background:#ffffff04;text-align:center}
.stat strong{font-size:12px}.stat small{color:#a89dbb;font-size:8px;text-transform:uppercase}
.character-moves{margin-top:10px;padding-top:9px;border-top:1px solid #ffffff10;color:#c8b9d5;font-size:9px;line-height:1.5}
.home-team-list,.owned-list{display:grid;gap:12px}
.team-slot-empty{display:flex;align-items:center;gap:12px;min-height:90px;padding:16px;border:1px dashed #ffffff25;border-radius:15px;color:#a99fba}
.team-slot-empty strong{display:block;color:#e5d8f1;font-size:12px}
.team-slot-empty small{display:block;margin-top:4px;font-size:10px}
.detail-card{display:grid;grid-template-columns:minmax(150px,210px) minmax(0,1fr);overflow:hidden;border:1px solid #ffffff17;border-radius:16px;background:linear-gradient(145deg,#211b2e,#12111b);box-shadow:0 10px 26px #05040a44}
.detail-art{position:relative;min-height:220px;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#905be94d,#221b36 70%)}
.detail-art:after{position:absolute;inset:auto 0 0;height:30%;background:linear-gradient(transparent,#15121d);content:"";pointer-events:none}
.detail-art img{width:100%;height:100%;min-height:220px;object-fit:cover;object-position:center 25%}
.detail-copy{display:grid;align-content:start;gap:12px;min-width:0;padding:16px}
.detail-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.detail-heading h2{margin:0;font-size:18px}
.detail-heading p{margin:5px 0 0;color:#a99fba;font-size:10px;line-height:1.5}
.detail-level{flex:none;padding:6px 8px;border:1px solid #d15beb38;border-radius:8px;background:#c744e812;color:#e8c4ff;font-size:10px;font-weight:800}
.detail-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.detail-stat{display:grid;gap:6px;min-width:0;padding:9px;border:1px solid #ffffff10;border-radius:10px;background:#ffffff04}
.detail-stat-heading{display:flex;align-items:baseline;justify-content:space-between;gap:5px}
.detail-stat-heading strong{font-size:12px}
.detail-stat-heading small{color:#a89dbb;font-size:9px;white-space:nowrap}
.growth-meter{position:relative;height:8px;overflow:hidden;border-radius:99px;background:#ffffff18}
.growth-meter i{position:absolute;top:0;bottom:0}
.growth-meter .growth-base{left:0;background:linear-gradient(90deg,#e83f65,#ff856a)}
.growth-meter .growth-level{background:linear-gradient(90deg,#a879ff,#e18bff)}
.detail-properties{display:flex;flex-wrap:wrap;gap:6px}
.detail-properties span,.move-chip{padding:5px 7px;border:1px solid #ffffff14;border-radius:7px;background:#ffffff05;color:#c9bdd8;font-size:9px}
.detail-move-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.detail-move-group{min-width:0;padding:10px;border:1px solid #ffffff10;border-radius:10px;background:#0e0c15}
.detail-move-group h3{margin:0 0 7px;color:#cfa1ff;font-size:9px;font-weight:900;letter-spacing:.1em;text-transform:uppercase}
.detail-move-list{display:grid;gap:5px;margin:0;padding:0;list-style:none}
.detail-move-list li{display:flex;align-items:flex-start;justify-content:space-between;gap:7px;color:#ded3e8;font-size:9px;line-height:1.4}
.detail-move-list li>span{display:grid;gap:2px;min-width:0}
.detail-move-list li small{flex:none;color:#a89dbb;font-size:8px}
.detail-move-list li>span small{font-size:7px}
.detail-move-list .move-empty{color:#a89dbb}
.catalog-tile{display:grid;width:100%;padding:0;overflow:hidden;border:1px solid #ffffff17;border-radius:16px;background:linear-gradient(155deg,#211b2e,#12111b);color:var(--ink);text-align:left;cursor:pointer;box-shadow:0 10px 26px #05040a55;animation:card-in .25s ease both;transition:transform .18s ease,border-color .18s ease}
.catalog-tile:hover,.catalog-tile:focus-visible{transform:translateY(-3px);border-color:#d15beb88;outline:2px solid #d15beb33;outline-offset:2px}
.catalog-tile.owned{border-color:#6ce4a1;box-shadow:0 0 0 2px #4bdc8b33,0 0 24px #4bdc8b2b,0 10px 26px #05040a55}
.catalog-tile.owned:hover,.catalog-tile.owned:focus-visible{border-color:#8df0b5;box-shadow:0 0 0 2px #4bdc8b55,0 0 28px #4bdc8b44,0 10px 26px #05040a55}
.catalog-tile-art{position:relative;height:230px;overflow:hidden;background:radial-gradient(ellipse at 50% 30%,#905be94d,#221b36 70%)}
.catalog-tile-art img{width:100%;height:100%;object-fit:cover;object-position:center 25%}
.catalog-tile-copy{display:grid;gap:5px;padding:12px}
.catalog-tile-copy strong{font-size:13px}
.catalog-tile-copy small{color:#a99fba;font-size:9px}
.catalog-sentinel{min-height:1px}
.catalog-load-more-wrap{display:flex;justify-content:center;margin:15px 0}
.catalog-load-more-wrap button[hidden]{display:none}
.character-dialog{width:min(720px,calc(100% - 24px));max-width:none;max-height:calc(100% - 24px);padding:0;overflow:auto;border:1px solid #d2a2ff77;border-radius:20px;background:#0b0d17;color:#f5f7fb;box-shadow:0 30px 110px #000d}
.character-dialog::backdrop{background:#03040bcc;backdrop-filter:blur(7px)}
.character-dialog-inner{padding:clamp(16px,4vw,28px);background:radial-gradient(ellipse at 50% 15%,#7251a055,transparent 58%),linear-gradient(145deg,#101525,#090b13 70%)}
.character-dialog-header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.character-dialog-header small{color:#d6bbff;font-size:10px;font-weight:850;letter-spacing:.18em}
.character-dialog-close{display:grid;width:36px;height:36px;place-items:center;border:1px solid #ffffff2a;border-radius:10px;background:#ffffff0b;color:#fff;font-size:22px;cursor:pointer}
.character-card-stage{display:grid;min-height:480px;place-items:center;overflow:hidden;perspective:1200px}
.rpg-flip-card{position:relative;width:min(330px,82vw);height:440px;transform-style:preserve-3d;cursor:pointer;animation:rpg-card-enter .9s cubic-bezier(.16,.76,.25,1) both;transition:transform .7s cubic-bezier(.2,.8,.2,1)}
.rpg-flip-card.is-back{transform:rotateY(180deg)}
.rpg-flip-face{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;border:1px solid #9de7ff99;border-radius:19px;background:linear-gradient(155deg,#173b56,#101a2d 58%,#101423);backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 20px 55px #0009,inset 0 0 0 5px #8ce2f012,inset 0 0 26px #72d9f022}
.rpg-flip-face:before{position:absolute;inset:8px;border:1px solid #9de7ff24;border-radius:13px;content:"";pointer-events:none}
.rpg-flip-front{padding:16px;transform:rotateY(0deg)}
.rpg-flip-back{gap:9px;padding:15px;overflow:auto;transform:rotateY(180deg);background:radial-gradient(circle,#285678,#10182a 67%)}
.rpg-flip-card.epic .rpg-flip-face{border-color:#ebc0ff;background:linear-gradient(155deg,#633c79,#261f43 58%,#151426);box-shadow:0 20px 65px #6d319799,inset 0 0 0 5px #f4d0ff12,inset 0 0 34px #d787ff55}
.rpg-flip-card.legendary .rpg-flip-face{border-color:#ffe28a;box-shadow:0 20px 70px #d49b2877,inset 0 0 0 5px #fff0b322,inset 0 0 38px #ffd65a66}
.rpg-flip-rarity{display:flex;justify-content:space-between;gap:8px;color:#91def5;font-size:9px;font-weight:900;letter-spacing:.17em}
.rpg-flip-art{position:relative;display:grid;flex:1;min-height:0;place-items:center;margin:13px 0 9px;overflow:hidden;border:1px solid #9de7ff24;border-radius:12px;background:radial-gradient(ellipse at 50% 48%,#3679a955,transparent 58%),linear-gradient(145deg,#162d45,#101425)}
.rpg-flip-art img{width:100%;height:100%;object-fit:contain}
.rpg-flip-copy{display:grid;gap:5px}
.rpg-flip-copy small,.rpg-flip-back small{color:#b4c3d5;font-size:9px}
.rpg-flip-copy strong{font-size:19px;line-height:1.2}
.rpg-flip-index{margin-top:8px;color:#91a9be;font-size:7px;font-weight:800;letter-spacing:.14em}
.rpg-flip-back h3{margin:0;color:#d8b8ff;font-size:9px;letter-spacing:.15em}
.detail-move-group-title{color:#d8b8ff;font-size:8px;letter-spacing:.12em}
.rpg-flip-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.rpg-flip-stats span{display:flex;justify-content:space-between;gap:5px;padding:6px 7px;border:1px solid #ffffff1a;border-radius:7px;background:#ffffff09;color:#b9c9dc;font-size:8px}
.rpg-flip-stats b{color:#fff;font-size:9px}
.rpg-flip-properties{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.rpg-flip-properties div{display:grid;gap:3px;min-width:0}
.rpg-flip-properties strong{color:#9eb2c7;font-size:7px;letter-spacing:.12em}
.rpg-flip-properties span{color:#edf4ff;font-size:8px;line-height:1.3;overflow-wrap:anywhere}
.rpg-flip-moves{display:grid;gap:5px;max-height:125px;overflow:auto;margin:0;padding:0;list-style:none}
.rpg-flip-moves li{display:flex;justify-content:space-between;gap:7px;color:#f4eaff;font-size:8px;line-height:1.3}
.rpg-flip-quote{margin:2px 0;padding:6px 9px;border-left:2px solid #c99eff99;border-radius:0 8px 8px 0;background:#ffffff0a;color:#e6dcff;font-size:8.5px;font-style:italic;line-height:1.38;overflow-wrap:anywhere}
.rpg-flip-hint{margin-top:auto;color:#bc9fe7;font-size:7px;font-weight:850;letter-spacing:.13em;text-align:center}
.character-dialog-actions{display:flex;justify-content:center;gap:9px;margin-top:12px}
.character-dialog-actions .button{min-width:150px}
.character-dialog-actions:empty{display:none}
.guide-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px}
.guide-card{position:relative;min-height:196px;overflow:hidden;padding:20px;border:1px solid #ffffff17;border-radius:17px;background:radial-gradient(ellipse at top right,#c744e81a,transparent 45%),linear-gradient(145deg,#1b1727,#12111c);color:var(--ink);text-decoration:none;transition:transform .18s ease,border-color .18s ease}
.guide-card:hover{transform:translateY(-3px);border-color:#d15beb77}
.guide-icon{display:grid;width:42px;height:42px;place-items:center;margin-bottom:16px;border:1px solid #d15beb3d;border-radius:13px;background:#c744e815;color:#e5b4ff;font-size:20px}
.step-number{position:absolute;top:19px;right:19px;color:#d996ff;font-size:11px;font-weight:900;letter-spacing:.1em}
.guide-card h2{margin:0;font-size:16px}
.guide-card p{margin:7px 0 0;color:#b3a9c1;font-size:11px;line-height:1.6}
#teamPanel{display:grid;gap:16px}
.team-build-banner{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:17px 19px;border:1px solid #d15beb3d;border-radius:16px;background:radial-gradient(ellipse at 90% 15%,#c744e81c,transparent 45%),linear-gradient(115deg,#21182e,#141321)}
.team-build-banner h2{margin:5px 0 0;font-size:18px}
.team-build-banner p{margin:6px 0 0;color:#b3a9c1;font-size:11px;line-height:1.5}
.team-build-actions{display:flex;align-items:center;gap:10px}
.ascension-balance{display:grid;gap:3px;min-width:105px;padding:9px 12px;border:1px solid #d15beb44;border-radius:11px;background:#c744e812;text-align:center}
.ascension-balance strong{color:#ecc8ff;font-size:16px}
.ascension-balance small{color:#b7a9c6;font-size:9px}
.owned-list{display:grid;gap:14px}
.team-catalog-entry{position:relative;min-width:0;border-radius:17px}
.team-catalog-entry.selected .catalog-tile{border-color:#6ce4a1;box-shadow:0 0 0 2px #4bdc8b33,0 0 24px #4bdc8b2b,0 10px 26px #05040a55}
.team-catalog-entry.selected .catalog-tile:hover{border-color:#8df0b5}
.team-catalog-toggle{position:absolute;top:10px;right:10px;z-index:2;display:grid;width:30px;height:30px;place-items:center;border:1px solid #ffffff55;border-radius:9px;background:#110d1ddc;cursor:pointer;backdrop-filter:blur(8px)}
.team-catalog-toggle input{width:17px;height:17px;margin:0;accent-color:#4fe293}
.sr-only{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.team-replacement-dialog{width:min(440px,calc(100% - 24px));max-width:none;padding:0;border:1px solid #b98aff77;border-radius:18px;background:#151120;color:var(--ink);box-shadow:0 25px 90px #000b}
.team-replacement-dialog::backdrop{background:#03020acc;backdrop-filter:blur(6px)}
.team-replacement-card{display:grid;gap:12px;padding:clamp(17px,4vw,25px);background:radial-gradient(ellipse at 80% 0,#c744e81b,transparent 48%),linear-gradient(145deg,#21182e,#12111b)}
.team-replacement-card header{display:flex;align-items:center;justify-content:space-between;gap:10px}
.team-replacement-card h2{margin:0;font-size:20px}
.team-replacement-card p{margin:0;color:#c5bbd4;font-size:12px;line-height:1.5}
.team-replacement-options{display:grid;gap:8px}
.team-replacement-option{display:grid;grid-template-columns:48px minmax(0,1fr) auto;align-items:center;gap:10px;width:100%;padding:8px;border:1px solid #ffffff20;border-radius:12px;background:#ffffff08;color:var(--ink);text-align:left;cursor:pointer}
.team-replacement-option:hover,.team-replacement-option:focus-visible{border-color:#6ce4a1;outline:2px solid #4bdc8b33}
.team-replacement-option img{width:48px;height:54px;border-radius:8px;background:#28213a;object-fit:cover}
.team-replacement-option span{display:grid;gap:4px;min-width:0}
.team-replacement-option strong{font-size:12px}
.team-replacement-option small{color:#a99fba;font-size:9px}
.team-replacement-option b{color:#8df0b5;font-size:10px}
.starter-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:13px}
.starter-pick{display:grid;gap:9px}
.starter-pick .character-art img{height:200px}
.starter-pick .button{width:100%}
.owned-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(235px,1fr));align-items:stretch;gap:14px}
.owned-character-card{display:grid;align-content:start;gap:9px;min-width:0;padding:10px;border:1px solid #ffffff15;border-radius:17px;background:linear-gradient(155deg,#1b1727,#111019);transition:border-color .16s ease,background .16s ease}
.owned-character-card.selected{border-color:#d15beb88;background:linear-gradient(155deg,#291b36,#15111e)}
.owned-character-card .character-card{height:100%;box-shadow:none}
.owned-character-card .character-art{min-height:175px}
.owned-character-card .character-art img{height:205px}
.owned-team-toggle{display:flex;align-items:center;gap:9px;min-height:34px;padding:3px 4px;color:#cfc4dc;font-size:10px;font-weight:750;cursor:pointer}
.owned-team-toggle input{width:17px;height:17px;accent-color:#c744e8}
.owned-character-card .button{width:100%}
.battle-panel{margin-bottom:14px}
.battle-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;padding-bottom:13px;border-bottom:1px solid #ffffff12}
.battle-head-actions{display:flex;align-items:center;gap:10px}
.battle-head h2{margin:0;font-size:20px}
.battle-meta{color:#aaa0bd;font-size:11px;line-height:1.5}
.battle-stage{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:14px}
.fighter-side{display:grid;align-content:start;gap:10px;min-width:0;padding:12px;border:1px solid #ffffff17;border-radius:16px;background:linear-gradient(160deg,#ffffff08,#ffffff02)}
.fighter-side.my-side{border-color:#a879ff4d;background:linear-gradient(160deg,#8e5cff12,#ffffff02)}
.fighter-side.opponent-side{border-color:#ff7f9a35;background:linear-gradient(160deg,#ff547c0c,#ffffff02)}
.fighter-side h3{display:flex;align-items:center;gap:8px;margin:0 0 2px;color:#e9d9ff;font-size:11px;font-weight:900;letter-spacing:.13em;text-transform:uppercase}
.fighter-side h3{overflow-wrap:anywhere}
.fighter-side h3:before{width:7px;height:7px;border-radius:50%;background:#d15beb;box-shadow:0 0 9px #d15beb88;content:""}
.opponent-side h3:before{background:#ff7897;box-shadow:0 0 9px #ff789788}
.fighter{position:relative;display:grid;width:100%;grid-template-columns:76px minmax(0,1fr);align-items:center;gap:11px;min-width:0;overflow:hidden;padding:9px;border:1px solid #ffffff17;border-radius:14px;background:#171421;color:var(--ink);font:inherit;text-align:left;transition:border-color .2s ease,box-shadow .2s ease,opacity .2s ease}
.fighter.targetable{cursor:pointer}
.fighter.targetable:hover,.fighter.targetable:focus-visible{border-color:#e4a4ff;outline:2px solid #e4a4ff33;outline-offset:1px}
.fighter.targetable[aria-pressed=true]{border-color:#f0bbff;background:linear-gradient(145deg,#7a3d8b44,#171421);box-shadow:inset 0 0 0 1px #e4a4ff55}
.fighter.targetable.ally-target[aria-pressed=true]{border-color:#79e3bc;background:linear-gradient(145deg,#28644c55,#171421)}
.fighter:disabled{opacity:1;cursor:default}
.fighter.is-active{z-index:1;border-color:#f0bbff;animation:active-fighter-glow 1.7s ease-in-out infinite alternate}
.opponent-side .fighter.is-active{border-color:#ffb5c3;animation:active-opponent-glow 1.7s ease-in-out infinite alternate}
.fighter.is-defeated{opacity:.55;filter:grayscale(.8)}
.fighter-portrait{display:block;width:76px;height:96px;max-width:100%;min-width:0;border-radius:10px;background:#28213a;object-fit:cover;object-position:center 25%}
.fighter-copy{display:grid;align-content:center;gap:5px;min-width:0;padding:0}
.fighter-turn-tag{display:inline-flex;align-self:start;padding:4px 7px;border:1px solid #e6a5ff75;border-radius:999px;background:#d15beb15;color:#f1d6ff;font-size:8px;font-weight:900;letter-spacing:.06em;text-transform:uppercase}
.opponent-side .fighter-turn-tag{border-color:#ff9bad80;background:#ff789711;color:#ffd2da}
.fighter-top{display:flex;align-items:center;justify-content:space-between;gap:9px}
.fighter-top strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
.fighter-top small{color:#c1b6d0;font-size:9px;white-space:nowrap}
.fighter-origin{color:#aaa0bd;font-size:8px}
.fighter-hp-label{display:block;margin-top:5px;color:#c5bbd4;font-size:10px}
.bar{height:8px;overflow:hidden;margin-top:7px;border-radius:99px;background:#ffffff18}
.bar i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#ff647e,#ffb66d);transition:width .3s ease}
.bar.hp.low i{background:linear-gradient(90deg,#e83f65,#ff856a)}
.resource-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:9px}
.resource-meter{display:grid;gap:5px;min-width:0}
.resource-meter small{overflow:hidden;color:#aaa0bd;font-size:8px;text-overflow:ellipsis;white-space:nowrap}
.resource-meter>i{display:block;height:5px;overflow:hidden;border-radius:9px;background:#ffffff13}
.resource-meter b{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#5b7dff,#9a8bff)}
.resource-meter.stamina b{background:linear-gradient(90deg,#40c99b,#9be773)}
.status-effects{margin-top:8px;padding:6px 8px;border:1px solid #ffbd6940;border-radius:8px;background:#ffbd690d;color:#ffd89a;font-size:9px}
.turn-banner{display:flex;align-items:center;gap:9px;margin:15px 0;padding:12px 14px;border:1px solid #c879ed55;border-radius:12px;background:linear-gradient(110deg,#c744e81c,#7357ef0e);color:#ead9ff;font-size:12px;font-weight:800}
.turn-banner:before{content:"✦";color:#e6adff}
.turn-banner.your-turn{border-color:#e2a1ff8a;background:linear-gradient(110deg,#bf4ce832,#7357ef18);box-shadow:inset 0 0 22px #b849e614}
.battle-controls{display:grid;gap:12px;padding:14px;border:1px solid #ffffff13;border-radius:15px;background:#100e18}
.battle-controls h3{margin:0;font-size:13px}
.control-label{display:flex;align-items:center;gap:8px;color:#c8bdd5;font-size:10px;font-weight:850;letter-spacing:.08em;text-transform:uppercase}
.move-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px}
.move-option{display:grid;gap:7px;min-height:92px;padding:11px;border:1px solid #ffffff17;border-radius:12px;background:linear-gradient(145deg,#211b2c,#171421);color:#f8f3ff;text-align:left;cursor:pointer;transition:transform .15s ease,border-color .15s ease,background .15s ease}
.move-option:hover{transform:translateY(-2px);border-color:#ce79ed88}
.move-option[aria-pressed="true"]{border-color:#dc8cff;background:linear-gradient(145deg,#7a3d8b66,#392c69);box-shadow:0 0 0 2px #d77af022}
.move-option.heal{border-color:#64d9a933}
.move-option.heal[aria-pressed="true"]{border-color:#77e4b7;background:linear-gradient(145deg,#225d5566,#292b58)}
.move-option strong{font-size:12px}
.move-option small{color:#b4a9c2;font-size:9px;line-height:1.4}
.move-type{display:flex;align-items:center;gap:6px;color:#d59aff;font-size:9px;font-weight:850;text-transform:uppercase}
.move-option.heal .move-type{color:#8ce5bd}
.target-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px}
.target-option{display:grid;gap:7px;padding:10px 11px;border:1px solid #ffffff17;border-radius:11px;background:#ffffff05;color:#f5efff;text-align:left;cursor:pointer}
.target-option:hover{border-color:#c879ed77}
.target-option[aria-pressed="true"]{border-color:#d990ff;background:#b451d51c;box-shadow:inset 0 0 0 1px #d990ff55}
.target-option.ally[aria-pressed="true"]{border-color:#71dfad;background:#4fc58d1a}
.target-option strong{font-size:11px}
.target-option small{color:#aaa0bd;font-size:9px}
.attack-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.room-panel{margin-top:14px}
.room-list{display:grid;gap:9px}
.room-card{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px;border:1px solid #ffffff14;border-radius:13px;background:linear-gradient(110deg,#ffffff07,#ffffff03);animation:card-in .2s ease both}
.room-card>div{display:grid;gap:5px;min-width:0}
.room-card strong{font-size:12px}
.room-card small,.room-team{color:#aaa0bd;font-size:10px}
.room-card{align-items:flex-start}
.room-team-cards{display:flex;flex-wrap:wrap;gap:7px;margin-top:5px}
.room-team-member{display:grid;grid-template-columns:36px minmax(0,1fr);align-items:center;gap:7px;min-width:120px;padding:5px;border:1px solid #ffffff14;border-radius:9px;background:#ffffff05}
.room-team-member img{width:36px;height:42px;border-radius:6px;background:#28213a;object-fit:cover}
.room-team-member span{display:grid;gap:3px;min-width:0}
.room-team-member strong{overflow:hidden;color:#e9e0f0;font-size:9px;text-overflow:ellipsis;white-space:nowrap}
.room-team-member small{color:#aaa0bd;font-size:8px}
.battle-log{margin-top:16px}
.battle-log h3{margin:0 0 8px;color:#d994ff;font-size:11px;letter-spacing:.1em;text-transform:uppercase}
.battle-events{display:grid;gap:8px;max-height:420px;overflow:auto;margin-top:0;padding:13px;border:1px solid #ffffff10;border-radius:12px;background:#0e0c15}
.battle-events p{margin:0;padding:7px 9px;border-left:2px solid #c879ed55;border-radius:0 7px 7px 0;background:#ffffff04;color:#e3d8ed;font-size:12px;line-height:1.55}
.notice{display:none;margin:0 0 12px;padding:10px 12px;border:1px solid #78e3bf44;border-radius:11px;background:#78e3bf10;color:#baf4dc;font-size:11px}
.notice.show{display:block}
.notice.error{border-color:#ff849955;background:#ff849911;color:#ffb1be}
.battle-dialog{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:20px;background:#080610d9;backdrop-filter:blur(9px);animation:dialog-fade .18s ease both}
.battle-dialog[hidden]{display:none}
.battle-dialog-card{position:relative;width:min(560px,100%);max-height:calc(100vh - 40px);overflow:auto;padding:clamp(24px,6vw,36px);border:1px solid #df99ff66;border-radius:22px;background:radial-gradient(ellipse at 50% -10%,#d153fb35,transparent 58%),linear-gradient(145deg,#241a32,#12101c);box-shadow:0 28px 100px #000b,0 0 50px #aa4eea24;text-align:center;animation:dialog-pop .25s cubic-bezier(.2,.8,.2,1) both}
.battle-dialog-card.result-victory{border-color:#79e3bc77;background:radial-gradient(ellipse at 50% -10%,#51d4a52b,transparent 58%),linear-gradient(145deg,#1c302d,#12101c)}
.battle-dialog-card.result-defeat{border-color:#ff849977;background:radial-gradient(ellipse at 50% -10%,#ff547c2b,transparent 58%),linear-gradient(145deg,#321c2a,#12101c)}
.battle-dialog-close{position:absolute;top:11px;right:13px;width:34px;height:34px;border:1px solid #ffffff20;border-radius:10px;background:#ffffff0b;color:#e8dff2;font-size:20px;cursor:pointer}
.battle-dialog-icon{display:grid;width:62px;height:62px;place-items:center;margin:0 auto 15px;border:1px solid #df99ff66;border-radius:19px;background:#c744e81a;color:#f0c5ff;font-size:29px;box-shadow:0 0 30px #be62ff20}
.result-victory .battle-dialog-icon{border-color:#79e3bc77;background:#79e3bc16;color:#a8f4d4}
.result-defeat .battle-dialog-icon{border-color:#ff849977;background:#ff849916;color:#ffb1be}
.battle-dialog-card h2{margin:8px 0;font-size:clamp(30px,6vw,38px)}
.battle-dialog-card p{margin:0;color:#e0d7e9;font-size:17px;line-height:1.65}
.battle-dialog-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:19px;text-align:left}
.battle-summary-item{display:grid;gap:4px;min-width:0;padding:11px 12px;border:1px solid #ffffff18;border-radius:11px;background:#ffffff08}
.battle-summary-item small{color:#b9aec9;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.battle-summary-item strong{overflow-wrap:anywhere;color:#f5eefe;font-size:15px;line-height:1.4}
.battle-dialog-events{margin-top:14px;padding:13px;border:1px solid #ffffff18;border-radius:12px;background:#0e0c1588;text-align:left}
.battle-dialog-events h3{margin:0 0 8px;color:#d994ff;font-size:12px;letter-spacing:.1em;text-transform:uppercase}
.battle-dialog-events ul{display:grid;gap:6px;margin:0;padding-left:19px;color:#e0d7e9}
.battle-dialog-events li{font-size:14px;line-height:1.5}
.battle-dialog-actions{display:flex;justify-content:center;gap:9px;margin-top:22px}
.battle-dialog-actions .button{min-width:120px}
#roomPanel[hidden]{display:none}
.footer{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:23px;padding:13px;border-top:1px solid #ffffff10;color:#8f849f;font-size:10px;text-align:center}
.footer span{color:#d895ff}
@keyframes card-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@keyframes active-fighter-glow{from{box-shadow:0 0 0 1px #d77af044,0 0 14px #ba57ff26;transform:translateY(0)}to{box-shadow:0 0 0 3px #e4a4ff77,0 0 30px #ba57ff77;transform:translateY(-2px)}}
@keyframes active-opponent-glow{from{box-shadow:0 0 0 1px #ff789744,0 0 14px #ff547c22;transform:translateY(0)}to{box-shadow:0 0 0 3px #ff9bad77,0 0 30px #ff547c66;transform:translateY(-2px)}}
@keyframes dialog-fade{from{opacity:0}to{opacity:1}}
@keyframes dialog-pop{from{opacity:0;transform:translateY(12px) scale(.96)}to{opacity:1;transform:translateY(0) scale(1)}}
@media(max-width:900px){.shell{padding-right:20px;padding-left:20px}.home-dashboard{grid-template-columns:1fr 1fr}.player-overview{grid-column:1/-1}.player-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.hero-emblem{width:145px;height:145px}.catalog-grid{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}}
@media(max-width:640px){.shell{padding:10px 12px 30px}.topbar{top:5px;padding:10px;border-radius:14px}.top-actions{gap:7px}.player-greeting{display:none}.group-badge{max-width:48vw;padding:6px 8px;font-size:10px}.brand-mark{width:36px;height:36px}.brand small{font-size:8px}.user-nav{margin-top:8px}.user-nav-link{min-height:36px;padding:7px 10px;font-size:10px}.user-nav-link>span{font-size:13px}.rpg-nav{margin:10px 0 7px}.rpg-tab{min-height:36px;padding:7px 10px;font-size:10px}.group-status{margin-bottom:10px;font-size:10px}.game-hero{min-height:unset;margin:8px 0 12px;padding:22px 18px;border-radius:18px}.game-hero h1{font-size:30px}.game-hero p{font-size:12px}.hero-actions{margin-top:15px}.hero-actions .button{flex:1}.hero-emblem{width:78px;height:78px}.hero-emblem span{font-size:25px}.hero-emblem strong{font-size:8px}.hero-emblem small{font-size:6px}.home-dashboard{grid-template-columns:1fr;gap:10px}.player-overview{grid-column:auto}.panel{padding:15px;border-radius:15px}.section-title{align-items:flex-start}.section-title h2,.panel h2{font-size:16px}.player-stats{gap:7px}.game-stat{min-height:64px;padding:9px}.game-stat-icon{width:32px;height:32px;font-size:14px}.game-stat-copy strong{font-size:15px}.game-stat-copy small{font-size:9px}.party-member{grid-template-columns:48px minmax(0,1fr) auto}.party-member img{width:48px;height:54px}.page-heading{margin:8px 0 12px;padding:19px 17px;border-radius:16px}.page-heading h1{font-size:28px}.page-heading p{font-size:11px}.catalog-toolbar{align-items:stretch;flex-direction:column;gap:10px;padding:12px}.catalog-filter{grid-template-columns:1fr;gap:6px}.catalog-filter select{min-height:42px}.catalog-count{align-self:flex-end}.catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.character-art{min-height:140px}.character-art img{height:155px}.character-copy{padding:10px}.character-card .character-copy h3{font-size:12px}.character-copy>p{font-size:9px}.stat-grid{gap:4px}.stat{padding:6px 3px}.stat strong{font-size:10px}.stat small{font-size:7px}.character-moves{font-size:8px}.guide-grid{grid-template-columns:1fr;gap:8px}.guide-card{min-height:unset;padding:15px}.guide-icon{width:35px;height:35px;margin-bottom:9px;font-size:16px}.guide-card h2{font-size:14px}.guide-card p{font-size:10px}.team-build-banner{align-items:stretch;flex-direction:column;padding:14px}.team-build-actions{align-items:stretch;flex-direction:column}.ascension-balance{grid-template-columns:auto 1fr;align-items:center;text-align:left}.ascension-balance strong{text-align:right}.starter-grid,.owned-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.starter-pick .character-art img{height:145px}.starter-pick .button{min-height:38px;padding:8px;font-size:10px}.owned-character-card{gap:6px;padding:7px}.owned-character-card .character-art{min-height:110px}.owned-character-card .character-art img{height:125px}.owned-team-toggle{font-size:9px}.owned-character-card .button{min-height:37px;padding:8px;font-size:10px}.battle-stage{gap:7px}.fighter-side{gap:7px;padding:7px}.fighter-side h3{font-size:8px;letter-spacing:.08em}.fighter-portrait-wrap{height:clamp(145px,44vw,220px)}.fighter-copy{padding:0 7px 8px}.fighter-top strong{font-size:10px}.fighter-hp-label{font-size:8px}.resource-row{gap:5px}.resource-meter small{font-size:7px}.battle-head{align-items:flex-start;flex-direction:column}.battle-head h2{font-size:17px}.battle-controls{padding:10px}.move-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.move-option{min-height:88px;padding:9px}.move-option strong{font-size:10px}.move-option small{font-size:8px}.target-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.target-option{padding:9px}.attack-row{align-items:stretch;flex-direction:column}.attack-row .button{width:100%}.room-card{align-items:stretch;flex-direction:column}.room-card .button{width:100%}.room-panel .section-title{align-items:stretch;flex-direction:column}.room-panel .section-title .button{width:100%}.battle-dialog-actions{flex-direction:column-reverse}.battle-dialog-actions .button{width:100%}.footer{font-size:9px}}
@media(max-width:640px){.battle-stage{grid-template-columns:1fr;gap:9px}.fighter-side{gap:8px;padding:9px}.fighter{grid-template-columns:64px minmax(0,1fr);gap:9px;padding:8px}.fighter-portrait{width:64px;height:82px}.fighter-copy{padding:0}.fighter-top strong{font-size:11px}.fighter-hp-label{font-size:9px}.battle-dialog{padding:12px}.battle-dialog-card{padding:25px 18px}.battle-dialog-card p{font-size:16px}.battle-dialog-summary{grid-template-columns:1fr}.battle-dialog-actions{flex-direction:column-reverse}.battle-dialog-actions .button{width:100%}}
@media(max-width:640px){.battle-head-actions{width:100%;justify-content:space-between}}
@media(max-width:380px){.game-hero h1{font-size:26px}.hero-emblem{width:64px;height:64px}.hero-emblem span{font-size:21px}.hero-actions{flex-direction:column}.catalog-grid{grid-template-columns:1fr}.character-art{min-height:180px}.character-art img{height:200px}.starter-grid,.owned-grid{grid-template-columns:1fr}.move-grid{grid-template-columns:1fr}}
@media(max-width:900px){.topbar{flex-wrap:wrap}.rpg-primary-nav{order:3;flex:0 0 100%;justify-content:flex-start;overflow-x:auto}.top-actions{margin-left:auto}}
@media(max-width:640px){.topbar{top:5px;padding:10px}.player-greeting{display:none}.group-badge{max-width:48vw;padding:6px 8px;font-size:10px}.rpg-primary-nav{justify-content:space-between}.rpg-primary-link{min-height:37px;padding:7px 9px;font-size:10px}.catalog-toolbar{align-items:stretch;flex-direction:column;gap:9px}.catalog-filter{grid-template-columns:70px minmax(0,1fr)}.catalog-filter select{min-width:0}.catalog-tile-art{height:165px}.detail-card{grid-template-columns:1fr}.detail-art,.detail-art img{height:190px;min-height:190px}.detail-copy{padding:13px}.detail-move-groups{grid-template-columns:repeat(2,minmax(0,1fr))}.owned-entry-actions{align-items:flex-start;flex-wrap:wrap}.battle-stage{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.fighter-side{gap:6px;padding:6px}.fighter-side h3{font-size:8px;letter-spacing:.04em}.fighter{grid-template-columns:42px minmax(0,1fr);gap:5px;padding:5px}.fighter-portrait{width:42px;height:54px}.fighter-top{align-items:flex-start;flex-direction:column;gap:2px}.fighter-top strong{font-size:9px}.fighter-top small{font-size:8px}.fighter-turn-tag{padding:3px 5px;font-size:7px}.fighter-hp-label{font-size:8px}.resource-row{grid-template-columns:1fr;gap:4px;margin-top:5px}.resource-meter small{font-size:7px}.fighter .status-effects{font-size:7px}.battle-log h3{font-size:10px}.battle-events p{font-size:11px}.room-card{align-items:stretch;flex-direction:column}.room-team-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.room-team-member{min-width:0}.character-card-stage{min-height:450px}.rpg-flip-card{height:420px}.character-dialog-actions .button{width:100%}}
@media(max-width:380px){.detail-stats{gap:5px}.detail-stat{padding:7px}.detail-stat-heading strong{font-size:10px}.detail-stat-heading small{font-size:8px}.battle-stage{gap:4px}.fighter-side{padding:4px}.fighter{grid-template-columns:36px minmax(0,1fr);gap:4px;padding:4px}.fighter-portrait{width:36px;height:48px}.fighter-top strong{font-size:8px}.room-team-cards{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`;

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function safeJson(value) {
    return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, character => ({
        "<": "\\u003c",
        ">": "\\u003e",
        "&": "\\u0026",
        "\u2028": "\\u2028",
        "\u2029": "\\u2029"
    })[character]);
}

function renderPage({
    page = "inicio",
    botName,
    userName,
    selectedPlatform = "",
    selectedGroupId = "",
    selectedGroupName = ""
}) {
    const activePage = Object.prototype.hasOwnProperty.call(PAGES, page) ? page : "inicio";
    const pageTitle = PAGES[activePage] || "RPG";
    const pageQuery = new URLSearchParams();
    if (selectedPlatform) pageQuery.set("plataforma", selectedPlatform);
    if (selectedGroupId) pageQuery.set("grupo", selectedGroupId);
    const querySuffix = pageQuery.toString() ? `?${pageQuery.toString()}` : "";
    const pages = Object.entries(PAGES).map(([id, label]) =>
        `<a class="rpg-primary-link${id === activePage ? " active" : ""}" href="${id === "inicio" ? "/rpg" : `/rpg/${id}`}${escapeHtml(querySuffix)}"${id === activePage ? ' aria-current="page"' : ""}><span aria-hidden="true">${PAGE_ICONS[id]}</span>${label}</a>`
    ).join("");
    const withContext = route => `${route}${escapeHtml(querySuffix)}`;
    const platformLabel = {
        discord: "Discord",
        telegram: "Telegram",
        whatsapp: "WhatsApp"
    }[selectedPlatform] || "Grupo";
    const contextValid = ["discord", "telegram", "whatsapp"].includes(selectedPlatform) && Boolean(selectedGroupId);
    const contextName = selectedGroupName || selectedGroupId || "Grupo atual";
    const initialData = safeJson({
        page: activePage,
        selectedPlatform,
        selectedGroupId,
        selectedGroupName: contextName,
        contextValid,
        userName: userName || "Jogador",
        catalogUrl: withContext("/rpg/catalogo")
    });

    const characterDialogMarkup = `<dialog id="characterCardDialog" class="character-dialog" aria-labelledby="characterDialogTitle"><div class="character-dialog-inner"><header class="character-dialog-header"><small id="characterDialogTitle">CARTA DO PERSONAGEM</small><button class="character-dialog-close" type="button" aria-label="Fechar carta">×</button></header><div class="character-card-stage"><article id="rpgFlipCard" class="rpg-flip-card" tabindex="0" role="button" aria-pressed="false" aria-label="Carta do personagem"><div id="rpgFlipFront" class="rpg-flip-face rpg-flip-front"></div><div id="rpgFlipBack" class="rpg-flip-face rpg-flip-back"></div></article></div><footer id="characterDialogActions" class="character-dialog-actions"></footer></div></dialog>`;
    let content = "";
    if (activePage === "inicio") {
        content = `<header class="page-heading"><span class="eyebrow">FORMAÇÃO ATIVA</span><h1>Sua equipe</h1><p>Os atributos refletem o nível atual de cada personagem.</p></header><section id="homeTeam" class="home-team-list"><div class="loading-card">Carregando sua equipe...</div></section>`;
    } else if (activePage === "catalogo") {
        content = `<header class="page-heading"><span class="eyebrow">ARQUIVO DE PERSONAGENS</span><h1>Catálogo</h1><p>Escolha uma base e filtre por raridade. Abra uma carta para ver a ficha completa.</p></header><div id="catalogNotice" class="notice" role="status" aria-live="polite"></div><section class="catalog-toolbar" aria-label="Filtros do catálogo"><label class="catalog-filter" for="catalogBaseFilter"><span>Base</span><select id="catalogBaseFilter" disabled><option>Carregando...</option></select></label><label class="catalog-filter" for="catalogRarityFilter"><span>Raridade</span><select id="catalogRarityFilter" disabled><option value="">Todas</option></select></label><span id="catalogCount" class="catalog-count" aria-live="polite"></span></section><div id="catalogGrid" class="catalog-grid"><div class="empty-state">Carregando personagens...</div></div><div class="catalog-load-more-wrap"><button id="catalogLoadMore" class="button secondary" type="button" hidden>Carregar mais personagens</button></div>${characterDialogMarkup}`;
    } else if (activePage === "equipe") {
        content = `<header class="page-heading"><span class="eyebrow">PERSONAGENS POSSUÍDOS</span><h1>Minha equipe</h1><p>Selecione até três personagens e organize sua formação.</p></header><div id="pageNotice" class="notice" role="status" aria-live="polite"></div><div id="teamPanel" class="panel"><div class="empty-state">Carregando sua equipe...</div></div><dialog id="teamReplacementDialog" class="team-replacement-dialog" aria-labelledby="teamReplacementTitle"><div class="team-replacement-card"><header><span class="eyebrow">FORMAÇÃO COMPLETA</span><button class="character-dialog-close" type="button" data-cancel-team-replacement aria-label="Cancelar substituição">×</button></header><h2 id="teamReplacementTitle">Quem deseja substituir?</h2><p id="teamReplacementPrompt"></p><div id="teamReplacementOptions" class="team-replacement-options"></div><button class="button secondary" type="button" data-cancel-team-replacement>Cancelar</button></div></dialog>${characterDialogMarkup}`;
    } else {
        content = `<header class="page-heading arena-heading"><span class="eyebrow">ARENA WEB</span><h1>Batalhar</h1><p>Encontre uma sala ou desafie alguém deste grupo.</p></header>
            <div id="battleNotice" class="notice" role="status" aria-live="polite"></div><div id="battleDialog" class="battle-dialog" role="dialog" aria-modal="true" aria-labelledby="battleDialogTitle" hidden></div><section id="activeBattle" class="panel battle-panel"><div class="empty-state">Carregando arena...</div></section><section id="roomPanel" class="panel room-panel" hidden><div class="section-title"><div><span class="eyebrow">LOBBY DO GRUPO</span><h2>Salas disponíveis</h2></div><button id="createRoom" class="button primary" type="button" disabled>＋ Criar sala</button></div><div id="roomList" class="room-list"><div class="empty-state">Carregando salas...</div></div></section>`;
    }

    return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<title>${escapeHtml(pageTitle)} · RPG · ${escapeHtml(botName)}</title>
<style>${GAME_STYLES}</style>
</head>
<body>
<main class="shell">
<header class="topbar"><a class="brand" href="${withContext("/rpg")}" aria-label="Início do RPG"><span class="brand-mark">✦</span><span>${escapeHtml(botName)}<small>AVENTURA · RPG</small></span></a><nav class="rpg-primary-nav" aria-label="Navegação do RPG">${pages}</nav><div class="top-actions"><span class="player-greeting">Olá, ${escapeHtml(userName || "aventureiro")}</span><span class="group-badge"><i></i>${escapeHtml(contextName)}<small>${platformLabel}</small></span></div></header>
<div id="groupStatus" class="group-status${contextValid ? "" : " error"}" role="status"${contextValid ? " hidden" : ""}>${contextValid ? `${escapeHtml(contextName)} · ${platformLabel}` : "Abra o RPG pelo painel do grupo para continuar sua jornada."}</div>
${content}
<footer class="footer"><span>⚔</span> Batalhas web entre jogadores web · uma partida ativa por jogador · turno de 2 minutos.</footer>
</main>
<script>
(() => {
  const config = ${initialData};
  const page = config.page;
  const currentContext = {
    platform: config.selectedPlatform,
    groupId: config.selectedGroupId,
    groupName: config.selectedGroupName
  };
  const hasCurrentContext = Boolean(config.contextValid);
  const groupStatus = document.getElementById("groupStatus");
  let state = null;
  let publicCatalog = null;
  let activeBattle = null;
  let battleEvents = [];
  let selectedMoveId = null;
  let selectedTargetIndex = null;
  let pendingTeamAdditionId = null;
  let catalogVisibleCount = 10;
  let catalogMatches = [];
  let catalogObserver = null;
  let teamSelectionOrder = [];
  let pollTimer = null;
  let lastRoomPoll = 0;
  let lastTurnDialogKey = null;
  let lastResultDialogKey = null;
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
  const setNotice = (message, isError = false) => {
    const node = document.getElementById("battleNotice") ||
      document.getElementById("pageNotice") ||
      document.getElementById("catalogNotice");
    if (!node) return;
    node.textContent = message || "";
    node.className = message ? \`notice show\${isError ? " error" : ""}\` : "notice";
  };
  function closeBattleDialog() {
    const dialog = document.getElementById("battleDialog");
    if (!dialog) return;
    dialog.hidden = true;
    dialog.innerHTML = "";
  }
  function showBattleDialog({
    kind = "",
    eyebrow,
    title,
    message,
    icon = "✦",
    summary = [],
    events = [],
    actions,
    onDismiss
  }) {
    const dialog = document.getElementById("battleDialog");
    if (!dialog) return;
    const buttons = actions.map((action, index) =>
      \`<button class="button \${action.primary ? "primary" : "secondary"}" type="button" data-dialog-action="\${index}">\${escapeHtml(action.label)}</button>\`
    ).join("");
    const summaryMarkup = summary.length
      ? \`<div class="battle-dialog-summary">\${summary.map(item => \`<div class="battle-summary-item"><small>\${escapeHtml(item.label)}</small><strong>\${escapeHtml(item.value)}</strong></div>\`).join("")}</div>\`
      : "";
    const eventsMarkup = events.length
      ? \`<div class="battle-dialog-events"><h3>Últimos acontecimentos</h3><ul>\${events.map(line => \`<li>\${escapeHtml(line)}</li>\`).join("")}</ul></div>\`
      : "";
    dialog.innerHTML = \`<section class="battle-dialog-card \${kind}" tabindex="-1"><button class="battle-dialog-close" type="button" data-dialog-dismiss aria-label="Fechar">×</button><span class="eyebrow">\${escapeHtml(eyebrow)}</span><span class="battle-dialog-icon" aria-hidden="true">\${escapeHtml(icon)}</span><h2 id="battleDialogTitle">\${escapeHtml(title)}</h2><p>\${escapeHtml(message)}</p>\${summaryMarkup}\${eventsMarkup}<div class="battle-dialog-actions">\${buttons}</div></section>\`;
    dialog.hidden = false;
    dialog.onclick = event => {
      if (event.target === dialog || event.target.closest("[data-dialog-dismiss]")) {
        onDismiss();
        return;
      }
      const actionButton = event.target.closest("[data-dialog-action]");
      if (actionButton) actions[Number(actionButton.dataset.dialogAction)]?.onClick();
    };
    dialog.onkeydown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        onDismiss();
      }
    };
    dialog.querySelector(".battle-dialog-card")?.focus();
  }
  function confirmBattleAction(message) {
    return new Promise(resolve => {
      const finish = answer => {
        closeBattleDialog();
        resolve(answer);
      };
      showBattleDialog({
        eyebrow: "CONFIRMAR AÇÃO",
        title: "Desistir da batalha?",
        message,
        icon: "!",
        actions: [
          { label: "Continuar lutando", onClick: () => finish(false) },
          { label: "Desistir", primary: true, onClick: () => finish(true) }
        ],
        onDismiss: () => finish(false)
      });
    });
  }
  async function request(action, extra = {}) {
    const response = await fetch("/api/account/rpg", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...currentContext, ...extra })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Não foi possível concluir a solicitação.");
    return data;
  }
  function showError(error) {
    groupStatus.textContent = error.message || "Não foi possível carregar o RPG.";
    groupStatus.classList.add("error");
    groupStatus.hidden = false;
    setNotice(error.message || "Não foi possível concluir a ação.", true);
  }
  async function loadState() {
    if (!hasCurrentContext) {
      state = null;
      renderPageState();
      return;
    }
    groupStatus.classList.remove("error");
    groupStatus.hidden = true;
    try {
      const hadActiveBattle = activeBattle?.status === "active";
      state = await request("state");
      activeBattle = state.battle || null;
      groupStatus.textContent = \`\${state.group.name} · \${state.group.platform}\`;
      groupStatus.hidden = true;
      renderPageState();
      const characterDialog = document.getElementById("characterCardDialog");
      if ((page === "catalogo" || page === "equipe") &&
          characterDialog?.open && characterDialog.dataset.characterId) {
        openCharacterCard(characterDialog.dataset.characterId);
      }
      if (hadActiveBattle && !activeBattle) {
        setNotice("A batalha foi encerrada ou o turno expirou. As recompensas foram processadas pelo RPG.");
      }
    } catch (error) {
      state = null;
      groupStatus.textContent = error.message || "Não foi possível carregar esse grupo.";
      groupStatus.classList.add("error");
      groupStatus.hidden = false;
      renderPageState();
    }
  }
  function renderPageState() {
    if (page === "inicio") renderHome();
    if (page === "catalogo") renderCatalog();
    if (page === "equipe") renderTeam();
    if (page === "batalhas") renderBattles();
  }
  const rarityNames = {
    comum: "Comum",
    incomum: "Incomum",
    raro: "Raro",
    epico: "Épico",
    lendario: "Lendário"
  };
  function getCharacterDetails(character) {
    const catalog = state?.catalog || publicCatalog?.catalog;
    const owned = state?.ownedCharacters?.find(item => Number(item.id) === Number(character.id)) || null;
    const save = owned?.save || null;
    const level = Number(save?.level) || 1;
    const stats = owned?.stats || character;
    const learnedMoves = owned?.learnedMoves || [];
    const progressionIds = character.podeClonarGolpes
      ? [character.golpeClonagemId]
      : character.golpesPermanentes || [];
    const learnedIds = new Set(learnedMoves.map(move => move.id));
    const upcomingMoves = owned?.upcomingMoves || progressionIds
      .filter(id => !learnedIds.has(id))
      .map(id => catalog?.golpes?.find(move => move.id === id))
      .filter(Boolean);
    return { catalog, owned, save, level, stats, learnedMoves, upcomingMoves };
  }
  function detailStatMarkup(character, stats, key, label) {
    const base = Math.max(0, Number(character[key]) || 0);
    const effective = Math.max(base, Number(stats[key]) || base);
    const basePercent = effective > 0 ? Math.min(100, 100 * base / effective) : 0;
    const levelPercent = Math.max(0, 100 - basePercent);
    const bonus = Math.max(0, effective - base);
    const formatStat = value => Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
    const displayedBase = formatStat(base);
    const displayedEffective = formatStat(effective);
    const displayedBonus = formatStat(bonus);
    return \`<div class="detail-stat"><div class="detail-stat-heading"><strong>\${label} · \${displayedEffective}</strong><small>\${displayedBase} base\${bonus ? \` + \${displayedBonus} nível\` : ""}</small></div><div class="growth-meter" aria-label="\${label}: \${displayedBase} base e \${displayedBonus} de bônus de nível"><i class="growth-base" style="width:\${basePercent}%"></i><i class="growth-level" style="left:\${basePercent}%;width:\${levelPercent}%"></i></div></div>\`;
  }
  function moveListMarkup(moves, emptyMessage, pending = false, currentLevel = 1) {
    if (!moves.length) return \`<li class="move-empty">\${escapeHtml(emptyMessage)}</li>\`;
    return moves.map(move => {
      const stateLabel = move.forgotten
        ? "esquecido"
        : move.pending
          ? "aguardando espaço"
          : pending
            ? Number(move.nivelDesbloqueio) <= currentLevel
              ? "disponível para aprender"
              : \`Nv. \${Number(move.nivelDesbloqueio) || 1}\`
            : "aprendido";
      const costs = move.custo || {};
      const moveDetails = [
        Number.isFinite(Number(move.dano)) ? \`Dano \${Number(move.dano)}\` : "",
        \`MP \${Number(costs.mana) || 0}\`,
        \`ST \${Number(costs.stamina) || 0}\`
      ].filter(Boolean).join(" · ");
      return \`<li><span>\${escapeHtml(move.nome)}<small>ID \${Number(move.id)} · \${moveDetails}</small></span><small>\${escapeHtml(stateLabel)}</small></li>\`;
    }).join("");
  }
  function detailCharacterCard(item) {
    const { character, save, stats, learnedMoves, upcomingMoves } = item;
    const level = Number(save?.level) || 1;
    const rarity = rarityNames[character.raridade] || character.raridade || "—";
    const properties = [
      \`ID \${Number(character.id)}\`,
      character.base || "Sem base",
      rarity
    ].map(value => \`<span>\${escapeHtml(value)}</span>\`).join("");
    const learned = moveListMarkup(learnedMoves, "Nenhum golpe aprendido.");
    const upcoming = moveListMarkup(upcomingMoves, "Nenhum golpe pendente.", true, level);
    const image = \`/api/rpg/characters/\${Number(character.id)}/image\`;
    return \`<article class="detail-card"><div class="detail-art"><span class="rarity">\${escapeHtml(rarity)}</span><img src="\${image}" alt="Arte de \${escapeHtml(character.nome)}" loading="lazy" onerror="this.remove()"></div><div class="detail-copy"><header class="detail-heading"><div><h2>\${escapeHtml(character.nome)}</h2><p>\${escapeHtml(character.base || "Sem base")} · ID \${Number(character.id)}</p></div><span class="detail-level">Nv. \${level}</span></header><div class="detail-properties">\${properties}</div><div class="detail-stats">\${detailStatMarkup(character, stats, "hp", "Vida")}\${detailStatMarkup(character, stats, "mana", "Mana")}\${detailStatMarkup(character, stats, "stamina", "Stamina")}\${detailStatMarkup(character, stats, "agilidade", "Agilidade")}</div><div class="detail-move-groups"><section class="detail-move-group"><h3>Golpes aprendidos · \${learnedMoves.length}</h3><ul class="detail-move-list">\${learned}</ul></section><section class="detail-move-group"><h3>Próximos golpes · \${upcomingMoves.length}</h3><ul class="detail-move-list">\${upcoming}</ul></section></div></div></article>\`;
  }
  function renderHome() {
    const container = document.getElementById("homeTeam");
    if (!container) return;
    if (!state) {
      const message = hasCurrentContext
        ? "Não foi possível carregar a equipe deste grupo."
        : "Abra o RPG pelo painel do grupo para carregar sua equipe.";
      container.innerHTML = \`<div class="empty-state">\${escapeHtml(message)}</div>\`;
      return;
    }
    const profile = state.profile;
    const byId = new Map((state.ownedCharacters || []).map(item => [Number(item.id), item]));
    const teamIds = (profile.teamCharacterIds || []).slice(0, 3);
    const cards = teamIds.map(id => byId.get(Number(id)))
      .filter(Boolean)
      .map(item => detailCharacterCard(item));
    while (cards.length < 3) {
      const slot = cards.length + 1;
      const message = profile.initialCharacterId === null
        ? "Escolha seu personagem inicial no Catálogo."
        : "Escolha alguém entre seus personagens em Minha equipe.";
      cards.push(\`<article class="team-slot-empty"><span class="game-stat-icon" aria-hidden="true">♟</span><div><strong>Vaga \${slot} · disponível</strong><small>\${escapeHtml(message)}</small></div></article>\`);
    }
    container.innerHTML = profile.initialCharacterId === null
      ? \`<div class="next-adventure"><span class="next-adventure-icon">✦</span><div><strong>Escolha seu personagem inicial</strong><p>A primeira escolha é feita na carta do personagem no Catálogo.</p></div></div>\${cards.join("")}\`
      : cards.join("");
  }
  function characterCard(character, { selectable = false, selected = false } = {}) {
    const rarity = rarityNames[character.raridade] || character.raridade || "—";
    const base = character.base || "Sem base";
    const image = \`/api/rpg/characters/\${Number(character.id)}/image\`;
    const owned = state?.ownedCharacters?.find(item => Number(item.id) === Number(character.id)) || null;
    const save = owned?.save;
    const tileClass = !selectable && owned ? "catalog-tile owned" : "catalog-tile";
    const tile = \`<button class="\${tileClass}" type="button" data-character-view="\${Number(character.id)}" aria-label="Abrir carta de \${escapeHtml(character.nome)}"><div class="catalog-tile-art"><span class="rarity">\${escapeHtml(rarity)}</span><img src="\${image}" alt="" loading="lazy" onerror="this.remove()"></div><span class="catalog-tile-copy"><strong>\${escapeHtml(character.nome)}</strong><small>\${escapeHtml(base)} · ID \${Number(character.id)}\${save ? \` · Nv. \${Number(save.level)}\` : ""}</small></span></button>\`;
    if (!selectable) return tile;
    return \`<article class="team-catalog-entry\${selected ? " selected" : ""}">\${tile}<label class="team-catalog-toggle"><input class="team-choice" type="checkbox" value="\${Number(character.id)}"\${selected ? " checked" : ""}><span class="sr-only">Incluir \${escapeHtml(character.nome)} na equipe</span></label></article>\`;
  }
  function flipCharacterCard() {
    const card = document.getElementById("rpgFlipCard");
    if (!card) return;
    const showBack = !card.classList.contains("is-back");
    card.classList.toggle("is-back", showBack);
    card.setAttribute("aria-pressed", String(showBack));
    const title = document.getElementById("characterDialogTitle");
    if (title) title.textContent = showBack ? "FICHA DO PERSONAGEM" : "CARTA DO PERSONAGEM";
    card.setAttribute("aria-label", showBack
      ? "Ficha do personagem. Clique para voltar à carta."
      : "Carta do personagem. Clique para ver os detalhes.");
  }
  function openCharacterCard(characterId) {
    const catalog = state?.catalog || publicCatalog?.catalog;
    const character = catalog?.personagens?.find(item => Number(item.id) === Number(characterId));
    const dialog = document.getElementById("characterCardDialog");
    const card = document.getElementById("rpgFlipCard");
    const front = document.getElementById("rpgFlipFront");
    const back = document.getElementById("rpgFlipBack");
    const actions = document.getElementById("characterDialogActions");
    if (!character || !dialog || !card || !front || !back || !actions) return;
    const details = getCharacterDetails(character);
    const rarity = rarityNames[character.raridade] || character.raridade || "—";
    const rarityClass = character.raridade === "epico"
      ? "epic"
      : character.raridade === "lendario"
        ? "legendary"
        : "";
    const image = \`/api/rpg/characters/\${Number(character.id)}/image\`;
    const statDetails = [
      ["Vida", "hp"], ["Mana", "mana"], ["Stamina", "stamina"], ["Agilidade", "agilidade"]
    ].map(([label, key]) => \`<span>\${label} <b>\${Number(details.stats[key]) || 0}\${Number(details.stats[key]) !== Number(character[key]) ? \` (base \${Number(character[key]) || 0})\` : ""}</b></span>\`).join("");
    const learned = moveListMarkup(details.learnedMoves, "Nenhum golpe aprendido.", false);
    const upcoming = moveListMarkup(details.upcomingMoves, "Sem outros golpes definidos.", true, details.level);
    const attributeName = id =>
      catalog?.fraquezas?.find(entry => Number(entry.id) === Number(id))?.nome || "ID " + id;
    const weaknesses = (character.fraquezas || []).map(attributeName).join(", ") || "Nenhuma";
    const affinities = (character.afinidades || []).map(attributeName).join(", ") || "Nenhuma";
    front.innerHTML = \`<div class="rpg-flip-rarity"><span>\${escapeHtml(rarity)}</span><span>✦ ✦ ✦</span></div><div class="rpg-flip-art"><img src="\${image}" alt="Arte de \${escapeHtml(character.nome)}" onerror="this.remove()"></div><div class="rpg-flip-copy"><small>\${escapeHtml(character.base || "Sem base")} · ID \${Number(character.id)}\${details.save ? \` · NÍVEL \${details.level}\` : ""}</small><strong>\${escapeHtml(character.nome)}</strong></div><span class="rpg-flip-index">RPG · ARQUIVO DE PERSONAGENS</span>\`;
    const quote = typeof character.fraseMarcante === "string" && character.fraseMarcante.trim()
      ? \`<blockquote class="rpg-flip-quote">“\${escapeHtml(character.fraseMarcante.trim())}”</blockquote>\`
      : "";
    back.innerHTML = \`<h3>FICHA DO PERSONAGEM · Nv. \${details.level}</h3><strong>\${escapeHtml(character.nome)}</strong><small>\${escapeHtml(character.base || "Sem base")} · ID \${Number(character.id)}</small><div class="rpg-flip-stats">\${statDetails}</div><div class="rpg-flip-properties"><div><strong>FRAQUEZAS</strong><span>\${escapeHtml(weaknesses)}</span></div><div><strong>AFINIDADES</strong><span>\${escapeHtml(affinities)}</span></div></div><strong class="detail-move-group-title">GOLPES APRENDIDOS</strong><ul class="rpg-flip-moves">\${learned}</ul><strong class="detail-move-group-title">PRÓXIMOS GOLPES</strong><ul class="rpg-flip-moves">\${upcoming}</ul>\${quote}<span class="rpg-flip-hint">CLIQUE NA CARTA PARA VOLTAR</span>\`;
    card.className = \`rpg-flip-card\${rarityClass ? \` \${rarityClass}\` : ""}\`;
    card.setAttribute("aria-pressed", "false");
    card.setAttribute("aria-label", \`Carta de \${character.nome}. Clique para ver os detalhes.\`);
    const mayChooseInitial = state?.profile?.initialCharacterId === null &&
      (state.initialOptions || []).some(item => Number(item.id) === Number(character.id)) &&
      !(state.ownedCharacters || []).some(item => Number(item.id) === Number(character.id));
    const mayAscend = Boolean(details.owned);
    dialog.dataset.characterId = String(character.id);
    actions.innerHTML = [
      mayChooseInitial
        ? \`<button class="button primary" type="button" data-initial-choice="\${Number(character.id)}">Escolher como personagem inicial</button>\`
        : "",
      mayAscend
        ? \`<button class="button secondary" type="button" data-ascend-choice="\${Number(character.id)}" aria-label="Ascender \${escapeHtml(character.nome)} por 1 ponto" \${Number(state?.profile?.ascensao) < 1 ? "disabled" : ""}>✦ Ascender · 1 ponto</button>\`
        : ""
    ].filter(Boolean).join("");
    if (!dialog.open) dialog.showModal();
  }
  async function performAscension(characterId, button) {
    button.disabled = true;
    try {
      const result = await request("ascend", { characterId: Number(characterId) });
      await loadState();
      if (!state) return;
      const learned = (result.learnedMoves || []).join(", ");
      const pending = (result.newlyPendingMoves || []).join(", ");
      const details = [
        \`\${result.character.name} avançou para o nível \${result.character.level}.\`,
        learned ? \`Novos golpes: \${learned}.\` : "",
        pending ? \`Golpes aguardando espaço: \${pending}.\` : ""
      ].filter(Boolean).join(" ");
      setNotice(details);
    } catch (error) {
      showError(error);
      button.disabled = false;
    }
  }
  function catalogPool() {
    const catalog = state?.catalog || publicCatalog?.catalog;
    if (!catalog) return [];
    const profile = state?.profile;
    if (!profile || profile.initialCharacterId === null) {
      const allowed = new Set((state?.initialOptions || publicCatalog?.initialOptions || []).map(item => Number(item.id)));
      const owned = new Set((state?.ownedCharacters || []).map(item => Number(item.id)));
      return catalog.personagens.filter(character =>
        allowed.has(Number(character.id)) && !owned.has(Number(character.id))
      );
    }
    return catalog.personagens || [];
  }
  function loadMoreCatalog() {
    const grid = document.getElementById("catalogGrid");
    const loadMore = document.getElementById("catalogLoadMore");
    if (!grid || !loadMore || loadMore.disabled || catalogVisibleCount >= catalogMatches.length) return;
    loadMore.disabled = true;
    const currentCount = grid.querySelectorAll(".catalog-tile").length;
    const nextCount = Math.min(currentCount + 10, catalogMatches.length);
    const nextMarkup = catalogMatches.slice(currentCount, nextCount).map(character => characterCard(character)).join("");
    grid.insertAdjacentHTML("beforeend", nextMarkup);
    catalogVisibleCount = nextCount;
    loadMore.hidden = catalogVisibleCount >= catalogMatches.length;
    loadMore.disabled = false;
    const count = document.getElementById("catalogCount");
    if (count) count.textContent = \`\${catalogVisibleCount} de \${catalogMatches.length} personagens\`;
    if (catalogObserver && !loadMore.hidden) {
      catalogObserver.unobserve(loadMore);
      catalogObserver.observe(loadMore);
    }
  }
  function renderCatalog() {
    const grid = document.getElementById("catalogGrid");
    if (!grid) return;
    const catalog = state?.catalog || publicCatalog?.catalog;
    const baseFilter = document.getElementById("catalogBaseFilter");
    const rarityFilter = document.getElementById("catalogRarityFilter");
    const count = document.getElementById("catalogCount");
    const loadMore = document.getElementById("catalogLoadMore");
    if (!catalog) {
      grid.innerHTML = '<div class="empty-state">Não foi possível carregar o catálogo.</div>';
      return;
    }
    const characters = catalogPool();
    const previousBase = baseFilter?.value || "";
    const previousRarity = rarityFilter?.value || "all";
    const bases = [...new Set(characters.map(character =>
      String(character.base || "Sem base").trim() || "Sem base"
    ))];
    if (baseFilter) {
      baseFilter.disabled = bases.length === 0;
      baseFilter.innerHTML = bases.map(base =>
        \`<option value="\${escapeHtml(base)}">\${escapeHtml(base)}</option>\`
      ).join("") || '<option value="">Nenhuma base</option>';
      baseFilter.value = bases.includes(previousBase) ? previousBase : bases[0] || "";
    }
    const rarityKeys = [...new Set(characters.map(character => character.raridade || "comum"))];
    const rarityOrder = ["comum", "incomum", "raro", "epico", "lendario"];
    rarityKeys.sort((first, second) => rarityOrder.indexOf(first) - rarityOrder.indexOf(second));
    if (rarityFilter) {
      rarityFilter.disabled = rarityKeys.length === 0;
      rarityFilter.innerHTML = '<option value="all">Todas</option>' + rarityKeys.map(rarity =>
        \`<option value="\${escapeHtml(rarity)}">\${escapeHtml(rarityNames[rarity] || rarity)}</option>\`
      ).join("");
      rarityFilter.value = rarityKeys.includes(previousRarity) ? previousRarity : "all";
    }
    const selectedBase = baseFilter?.value || "";
    const selectedRarity = rarityFilter?.value || "all";
    catalogMatches = characters.filter(character =>
      String(character.base || "Sem base").trim() === selectedBase &&
      (selectedRarity === "all" || character.raridade === selectedRarity)
    );
    catalogVisibleCount = Math.min(Math.max(catalogVisibleCount, 10), catalogMatches.length);
    if (count) count.textContent = \`\${Math.min(catalogVisibleCount, catalogMatches.length)} de \${catalogMatches.length} personagens\`;
    grid.innerHTML = catalogMatches.slice(0, catalogVisibleCount).map(character => characterCard(character)).join("") ||
      \`<div class="empty-state">\${characters.length ? "Nenhum personagem corresponde a esses filtros." : state?.profile?.initialCharacterId === null ? "Não há personagens iniciais disponíveis." : "O catálogo ainda não possui personagens."}</div>\`;
    if (loadMore) loadMore.hidden = catalogVisibleCount >= catalogMatches.length;
    if (catalogObserver) catalogObserver.disconnect();
    if (loadMore && !loadMore.hidden && typeof IntersectionObserver === "function") {
      catalogObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) loadMoreCatalog();
      }, { rootMargin: "260px" });
      catalogObserver.observe(loadMore);
    }
  }
  async function loadPublicCatalog() {
    try {
      publicCatalog = await request("catalog");
      renderCatalog();
    } catch (error) {
      const grid = document.getElementById("catalogGrid");
      if (grid) grid.innerHTML = \`<div class="empty-state">\${escapeHtml(error.message || "Não foi possível carregar o catálogo.")}</div>\`;
    }
  }
  function updateTeamSelectionCount(panel = document.getElementById("teamPanel")) {
    if (!panel) return;
    const selectedCount = panel.querySelectorAll(".team-choice:checked").length;
    const count = panel.querySelector("#teamSelectionCount");
    const clearButton = panel.querySelector("#clearTeam");
    if (count) count.textContent = \`FORMAÇÃO · \${selectedCount}/3\`;
    if (clearButton) clearButton.disabled = selectedCount === 0;
  }
  function openTeamReplacementDialog(characterId, selectedInputs) {
    const dialog = document.getElementById("teamReplacementDialog");
    const prompt = document.getElementById("teamReplacementPrompt");
    const options = document.getElementById("teamReplacementOptions");
    const character = state?.ownedCharacters?.find(item => Number(item.id) === Number(characterId));
    if (!dialog || !prompt || !options || !character) {
      setNotice("Não foi possível abrir a substituição da equipe.", true);
      return;
    }
    const replacements = selectedInputs.map(input => {
      const current = state.ownedCharacters.find(item => Number(item.id) === Number(input.value));
      if (!current) return "";
      return \`<button class="team-replacement-option" type="button" data-replace-team-id="\${Number(current.id)}"><img src="/api/rpg/characters/\${Number(current.id)}/image" alt="" onerror="this.remove()"><span><strong>\${escapeHtml(current.character.nome)}</strong><small>\${escapeHtml(current.character.base || "Sem base")} · ID \${Number(current.id)}</small></span><b>Substituir</b></button>\`;
    }).filter(Boolean);
    if (!replacements.length) {
      setNotice("Não foi possível encontrar os personagens atuais da equipe.", true);
      return;
    }
    pendingTeamAdditionId = Number(characterId);
    prompt.textContent = \`Sua equipe já tem três personagens. Escolha quem sai para incluir \${character.character.nome}.\`;
    options.innerHTML = replacements.join("");
    if (!dialog.open) dialog.showModal();
  }
  function renderTeam() {
    const panel = document.getElementById("teamPanel");
    if (!panel) return;
    if (!state) {
      panel.innerHTML = '<div class="empty-state">Abra esta tela pelo painel do grupo para carregar sua equipe.</div>';
      return;
    }
    const profile = state.profile;
    if (profile.initialCharacterId === null) {
      panel.innerHTML = \`<div class="team-build-banner"><div><span class="eyebrow">PRIMEIRO PASSO</span><h2>Escolha seu personagem inicial</h2><p>A escolha permanente é feita na carta do personagem.</p></div><a class="button primary" href="\${escapeHtml(config.catalogUrl)}">Abrir Catálogo</a></div>\`;
      return;
    }
    const owned = state.ownedCharacters || [];
    teamSelectionOrder = (profile.teamCharacterIds || []).map(Number);
    const selected = new Set(teamSelectionOrder);
    const ascensionPoints = Number(profile.ascensao) || 0;
    panel.innerHTML = \`<div class="team-build-banner"><div><span id="teamSelectionCount" class="eyebrow">FORMAÇÃO · \${selected.size}/3</span><h2>Organize sua equipe</h2><p>Marque até três personagens; a ordem em que forem selecionados define a ordem de batalha.</p></div><div class="team-build-actions"><div class="ascension-balance" aria-label="\${ascensionPoints} pontos de Ascensão disponíveis"><strong>✦ \${ascensionPoints}</strong><small>Pontos de Ascensão</small></div><button id="clearTeam" class="button danger" type="button"\${selected.size ? "" : " disabled"}>Apagar equipe</button><button id="saveTeam" class="button primary" type="button">Salvar equipe</button></div></div><div class="catalog-grid owned-list">\${owned.map(item => characterCard(item.character, { selectable: true, selected: selected.has(Number(item.id)) })).join("")}</div>\${owned.length ? "" : '<div class="empty-state">Você ainda não possui personagens.</div>'}\`;
    panel.querySelectorAll(".team-choice").forEach(input => input.addEventListener("change", () => {
      const checked = [...panel.querySelectorAll(".team-choice:checked")];
      if (checked.length > 3) {
        input.checked = false;
        input.closest(".team-catalog-entry")?.classList.remove("selected");
        openTeamReplacementDialog(Number(input.value), checked.filter(selectedInput => selectedInput !== input));
        return;
      }
      const characterId = Number(input.value);
      teamSelectionOrder = teamSelectionOrder.filter(id => id !== characterId);
      if (input.checked) teamSelectionOrder.push(characterId);
      input.closest(".team-catalog-entry")?.classList.toggle("selected", input.checked);
      updateTeamSelectionCount(panel);
    }));
    panel.querySelector("#clearTeam")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await request("team.clear");
        await loadState();
        if (!state) return;
        setNotice("Equipe apagada. Selecione os personagens que deseja usar e salve a equipe.");
      } catch (error) {
        showError(error);
        button.disabled = false;
      }
    });
    panel.querySelector("#saveTeam")?.addEventListener("click", async event => {
      const selectedIds = new Set(
        [...panel.querySelectorAll(".team-choice:checked")].map(input => Number(input.value))
      );
      const ids = teamSelectionOrder.filter(id => selectedIds.has(id));
      for (const id of selectedIds) {
        if (!ids.includes(id)) ids.push(id);
      }
      if (ids.length < 1 || ids.length > 3) {
        setNotice("Escolha de um a três personagens para sua equipe.", true);
        return;
      }
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await request("team.set", { characterIds: ids });
        await loadState();
        if (!state) return;
        setNotice("Equipe salva com sucesso.");
      } catch (error) { showError(error); button.disabled = false; }
    });
  }
  function fighterMarkup(fighter, isActive, {
    targetIndex = null,
    targetable = false,
    selected = false,
    allyTarget = false
  } = {}) {
    const hpPercent = Math.max(0, Math.min(100, 100 * fighter.hp / Math.max(1, fighter.maxHp)));
    const hpClass = hpPercent < 30 ? "bar hp low" : "bar hp";
    const manaPercent = Math.max(0, Math.min(100, 100 * fighter.mana / Math.max(1, fighter.maxMana)));
    const staminaPercent = Math.max(0, Math.min(100, 100 * fighter.stamina / Math.max(1, fighter.maxStamina)));
    const effects = (fighter.effects || []).map(effect => effect.name || effect.nome).filter(Boolean).join(" · ");
    const definition = state?.catalog?.personagens?.find(item =>
      Number(item.id) === Number(fighter.characterId)
    );
    const portrait = Number.isSafeInteger(Number(fighter.characterId))
      ? \`<img class="fighter-portrait" src="/api/rpg/characters/\${Number(fighter.characterId)}/image" alt="Arte de \${escapeHtml(fighter.name)}" loading="lazy" onerror="this.remove()">\`
      : "";
    const classes = \`fighter\${isActive ? " is-active" : ""}\${fighter.hp <= 0 ? " is-defeated" : ""}\${targetable ? " targetable" : ""}\${allyTarget ? " ally-target" : ""}\`;
    const content = \`\${portrait}<div class="fighter-copy"><div class="fighter-top"><strong>\${escapeHtml(fighter.name)}</strong><small>Nv. \${Number(fighter.level)}</small></div><small class="fighter-origin">\${escapeHtml(definition?.base || "Personagem")} · \${escapeHtml(rarityNames[definition?.raridade] || definition?.raridade || "—")}</small>\${isActive ? '<span class="fighter-turn-tag">Turno ativo</span>' : ""}<small class="fighter-hp-label">\${Number(fighter.hp)}/\${Number(fighter.maxHp)} HP</small><div class="\${hpClass}"><i style="width:\${hpPercent}%"></i></div><div class="resource-row"><span class="resource-meter"><small>MP \${Number(fighter.mana)}/\${Number(fighter.maxMana)}</small><i><b style="width:\${manaPercent}%"></b></i></span><span class="resource-meter stamina"><small>ST \${Number(fighter.stamina)}/\${Number(fighter.maxStamina)}</small><i><b style="width:\${staminaPercent}%"></b></i></span></div>\${effects ? \`<div class="status-effects">\${escapeHtml(effects)}</div>\` : ""}</div>\`;
    if (!targetable) return \`<article class="\${classes}">\${content}</article>\`;
    return \`<button class="\${classes}" type="button" data-target="\${Number(targetIndex)}" aria-pressed="\${selected}" aria-label="Selecionar \${escapeHtml(fighter.name)} como alvo">\${content}</button>\`;
  }
  function battleLogMarkup(events) {
    const recentFirst = [...events].reverse();
    return \`<section class="battle-log"><h3>Histórico completo · mais recentes primeiro</h3><div class="battle-events" aria-live="polite">\${recentFirst.length ? recentFirst.map(line => \`<p>\${escapeHtml(line)}</p>\`).join("") : "<p>Os acontecimentos da batalha aparecerão aqui.</p>"}</div></section>\`;
  }
  function renderBattle() {
    const panel = document.getElementById("activeBattle");
    if (!panel) return;
    const battle = activeBattle;
    if (!battle) {
      selectedMoveId = null;
      selectedTargetIndex = null;
      closeBattleDialog();
      panel.innerHTML = '<div class="empty-state">Você não tem uma batalha web ativa. Crie uma sala ou entre em uma disponível.</div>';
      return;
    }
    if (battle.status === "completed") {
      selectedMoveId = null;
      selectedTargetIndex = null;
      const winner = battle.players?.[battle.winnerSide]?.name || "Jogador";
      const victory = battle.winnerSide === battle.mySide;
      const reasons = {
        team_defeated: "Equipe derrotada",
        effect_damage: "Efeito de batalha",
        timeout: "Tempo esgotado",
        surrender: "Desistência"
      };
      const reason = reasons[battle.reason] || "Resultado final";
      const allResultEvents = battle.events?.length ? battle.events : battleEvents;
      const resultEvents = allResultEvents.slice(-5).reverse();
      panel.innerHTML = \`<div class="battle-head"><div><span class="eyebrow">RESULTADO FINAL</span><h2>\${victory ? "Vitória!" : "Derrota"}</h2></div><span class="battle-meta">\${escapeHtml(reason)}</span></div><div class="turn-banner \${victory ? "your-turn" : ""}">\${escapeHtml(winner)} venceu a batalha.</div>\${battleLogMarkup(allResultEvents)}\`;
      const resultKey = \`\${battle.id}:\${battle.winnerSide}\`;
      if (lastResultDialogKey !== resultKey) {
        lastResultDialogKey = resultKey;
        showBattleDialog({
          kind: victory ? "result-victory" : "result-defeat",
          eyebrow: "RESULTADO DA BATALHA",
          title: victory ? "Vitória!" : "Derrota",
          message: victory ? "Sua equipe venceu a batalha. Confira o resumo e as recompensas." : \`\${winner} venceu desta vez. Confira o resumo da partida.\`,
          icon: victory ? "✦" : "⚔",
          summary: [
            { label: "Jogadores", value: battle.players.map(player => player.name).join(" × ") },
            { label: "Vencedor", value: winner },
            { label: "Rodadas", value: battle.round },
            { label: "Resultado", value: reason },
            { label: "XP recebido", value: \`+\${Number(battle.xpRewards?.[battle.mySide]) || (victory ? 10 : 1)} XP\` }
          ],
          events: resultEvents,
          actions: [{ label: "Ver resultado", primary: true, onClick: closeBattleDialog }],
          onDismiss: closeBattleDialog
        });
      }
      return;
    }
    const turn = battle.turn;
    const yourTurn = Boolean(turn?.isYourTurn);
    if (yourTurn && turn) {
      const turnKey = \`\${battle.id}:\${battle.round}:\${turn.actorSide}:\${turn.actorIndex}\`;
      if (lastTurnDialogKey !== turnKey) {
        lastTurnDialogKey = turnKey;
        showBattleDialog({
          eyebrow: \`RODADA \${Number(battle.round)} · SUA VEZ\`,
          title: turn.availableMoves.length ? "É a sua vez!" : "Equipe sem ações!",
          message: turn.availableMoves.length
            ? \`\${turn.actorName} está em campo. Escolha um golpe e prepare sua ação.\`
            : "Nenhum personagem da sua equipe consegue executar um golpe com os recursos atuais.",
          icon: turn.availableMoves.length ? "⚔" : "!",
          actions: [{
            label: turn.availableMoves.length ? "Escolher golpe" : "Entendi",
            primary: true,
            onClick: closeBattleDialog
          }],
          onDismiss: closeBattleDialog
        });
      }
    }
    if (!yourTurn || !turn) {
      selectedMoveId = null;
      selectedTargetIndex = null;
    }
    let selectedMove = turn?.availableMoves.find(move => move.id === selectedMoveId) || null;
    if (!selectedMove) {
      selectedMoveId = null;
      selectedTargetIndex = null;
    } else {
      const currentTargets = ["cura","escudo"].includes(selectedMove.tipoAcao)
        ? turn.healingTargets
        : selectedMove.tipoAcao === "concentrar" ? [] : turn.availableTargets;
      if (!currentTargets.some(target => Number(target.targetIndex) === selectedTargetIndex)) {
        selectedTargetIndex = null;
      }
    }
    const currentTargets = selectedMove
      ? ["cura","escudo"].includes(selectedMove.tipoAcao)
        ? turn.healingTargets
        : selectedMove.tipoAcao === "concentrar" ? [] : turn.availableTargets
      : [];
    const targetSide = ["cura","escudo"].includes(selectedMove?.tipoAcao)
      ? Number(turn?.actorSide)
      : 1 - Number(turn?.actorSide);
    const targetsByFighter = new Map(currentTargets.map(target => [
      \`\${targetSide}:\${Number(target.characterIndex)}\`,
      target
    ]));
    const displayOrder = [battle.mySide, 1 - battle.mySide];
    const teams = displayOrder.map(side => {
      const player = battle.players[side];
      const isMine = side === battle.mySide;
      const cards = player.team.map((fighter, fighterIndex) => {
        const isActor = Number(turn?.actorSide) === side &&
          (turn?.actorIndex == null ? turn?.actorName === fighter.name : Number(turn.actorIndex) === fighterIndex);
        const target = targetsByFighter.get(\`\${side}:\${fighterIndex}\`);
        return fighterMarkup(fighter, isActor, {
          targetable: Boolean(yourTurn && target),
          targetIndex: target?.targetIndex,
          selected: target ? Number(target.targetIndex) === selectedTargetIndex : false,
          allyTarget: Boolean(["cura","escudo"].includes(selectedMove?.tipoAcao))
        });
      }).join("");
      return \`<section class="fighter-side \${isMine ? "my-side" : "opponent-side"}"><h3>\${isMine ? "Sua equipe" : "Adversário"} · \${escapeHtml(player.name)}</h3>\${cards}</section>\`;
    }).join("");
    let controls = \`<div class="turn-banner">Vez de \${escapeHtml(turn?.actorPlayerName || turn?.actorName || "outro jogador")} · \${escapeHtml(turn?.actorName || "aguarde sua vez")}.</div>\`;
    if (yourTurn && turn) {
      if (!turn.availableMoves.length) {
        controls = \`<div class="turn-banner">Nenhum personagem da sua equipe consegue agir com os recursos atuais.</div>\`;
      } else {
        const moves = turn.availableMoves.map(move => {
          const healing = move.tipoAcao === "cura";
          const shield = move.tipoAcao === "escudo";
          const charging = move.tipoAcao === "concentrar";
          const label = healing ? "✚ Cura" : shield ? "▣ Escudo" : charging ? "◉ Concentrar" : "✦ Ataque";
          const detail = healing ? \`Cura \${Number(move.damageAtLevel)} HP\`
            : shield ? \`Escudo \${Number(move.escudoHp)} HP\`
              : charging ? \`Próximo golpe ×\${Number(move.multiplicadorCarga)}\`
                : \`Dano \${Number(move.damageAtLevel)}\`;
          return \`<button class="move-option\${healing || shield ? " heal" : ""}" type="button" data-move="\${Number(move.id)}" aria-pressed="\${Number(move.id) === selectedMoveId}"><span class="move-type">\${label}</span><strong>\${escapeHtml(move.nome)}</strong><small>\${detail} · MP \${Number(move.custo?.mana) || 0} · ST \${Number(move.custo?.stamina) || 0}\${move.personagemSecundarioNome ? \` · combinado com \${escapeHtml(move.personagemSecundarioNome)}\` : ""}</small></button>\`;
        }).join("");
        const selectedTarget = currentTargets.find(target =>
          Number(target.targetIndex) === selectedTargetIndex
        );
        const targetPrompt = selectedMove
          ? selectedTarget
            ? \`\${selectedTarget.name} selecionado.\`
            : selectedMove.tipoAcao === "concentrar"
              ? "Esta ação não exige alvo."
              : currentTargets.length
                ? \`Toque em um card \${["cura","escudo"].includes(selectedMove.tipoAcao) ? "da sua equipe" : "do adversário"} para escolher o alvo.\`
                : "Esta ação será executada automaticamente."
          : "Selecione um golpe; depois escolha o alvo diretamente em um card.";
        const attackDisabled = !selectedMove ||
          (selectedMove.tipoAcao !== "concentrar" && currentTargets.length > 0 && selectedTargetIndex === null);
        controls = \`<div class="turn-banner your-turn">Sua vez: \${escapeHtml(turn.actorName)}. Escolha um golpe e toque no card do alvo.</div><section class="battle-controls" aria-label="Comandos do turno"><span class="control-label">Golpes disponíveis</span><div class="move-grid">\${moves}</div><div class="attack-row"><span id="actionHint" class="battle-meta">\${escapeHtml(targetPrompt)}</span><button id="attackButton" class="button primary" type="button"\${attackDisabled ? " disabled" : ""}>Executar ação <span aria-hidden="true">→</span></button></div></section>\`;
      }
    }
    const battleEventsToShow = battle.events?.length ? battle.events : battleEvents;
    panel.innerHTML = \`<div class="battle-head"><div><span class="eyebrow">ARENA WEB · RODADA \${Number(battle.round)}</span><h2>Batalha em andamento</h2></div><div class="battle-head-actions"><span class="battle-meta">\${escapeHtml(battle.turnDeadlineAt ? \`Turno até \${new Date(battle.turnDeadlineAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}\` : "Ação em andamento")}</span><button id="passTurnButton" class="button secondary" type="button"\${yourTurn ? "" : " disabled"}>Passar a vez</button><button id="surrenderButton" class="button danger" type="button">Desistir da batalha</button></div></div><div class="battle-stage">\${teams}</div>\${controls}\${battleLogMarkup(battleEventsToShow)}\`;
    const attackButton = panel.querySelector("#attackButton");
    panel.querySelectorAll("[data-target]").forEach(button => button.addEventListener("click", event => {
      selectedTargetIndex = Number(event.currentTarget.dataset.target);
      renderBattle();
    }));
    panel.querySelectorAll("[data-move]").forEach(button => button.addEventListener("click", event => {
      const moveId = Number(event.currentTarget.dataset.move);
      selectedMove = turn.availableMoves.find(move => move.id === moveId) || null;
      if (selectedMoveId !== moveId) selectedTargetIndex = null;
      selectedMoveId = selectedMove?.id ?? null;
      renderBattle();
    }));
    panel.querySelector("#attackButton")?.addEventListener("click", async event => {
      if (!selectedMove || event.currentTarget.disabled) return;
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await request("battle.attack", {
          battleId: battle.id,
          moveId: Number(selectedMove.id),
          targetIndex: selectedTargetIndex
        });
        battleEvents = result.events || [];
        activeBattle = result.battle || null;
        if (result.expired || result.completed) setNotice(result.expired ? "O tempo do turno acabou." : "A batalha terminou.");
        else setNotice("");
        await loadState();
        if (result.battle?.status === "completed") {
          activeBattle = result.battle;
          renderBattle();
        }
      } catch (error) { showError(error); button.disabled = false; }
    });
    panel.querySelector("#passTurnButton")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await request("battle.pass", { battleId: battle.id });
        battleEvents = result.events || [];
        activeBattle = result.battle || null;
        if (result.expired || result.completed) {
          setNotice(result.expired ? "O tempo do turno acabou." : "A batalha terminou.");
        } else {
          setNotice("Vez passada.");
        }
        await loadState();
        if (result.battle?.status === "completed") {
          activeBattle = result.battle;
          renderBattle();
        }
      } catch (error) { showError(error); button.disabled = false; }
    });
    panel.querySelector("#surrenderButton")?.addEventListener("click", async event => {
      if (!await confirmBattleAction("A batalha será encerrada e a vitória ficará com seu adversário.")) return;
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const result = await request("battle.surrender", { battleId: battle.id });
        activeBattle = result.battle;
        battleEvents = ["Você desistiu da batalha."];
        setNotice("Batalha encerrada.");
        renderBattle();
        renderRooms();
      } catch (error) { showError(error); button.disabled = false; }
    });
  }
  function renderRooms() {
    const list = document.getElementById("roomList");
    const create = document.getElementById("createRoom");
    if (!list) return;
    const battleIsActive = activeBattle?.status === "active";
    const roomPanel = document.getElementById("roomPanel");
    if (roomPanel) roomPanel.hidden = !state || battleIsActive;
    if (create) create.disabled = !state || battleIsActive || !hasCurrentContext;
    if (!state) {
      list.innerHTML = '<div class="empty-state">As salas aparecem aqui quando o grupo atual estiver carregado.</div>';
      return;
    }
    const rooms = state.rooms || [];
    list.innerHTML = rooms.length ? rooms.map(room => {
      const isOwner = room.isOwner;
      const remainingMinutes = Math.max(0, Math.ceil((Date.parse(room.expiresAt) - Date.now()) / 60000));
      const action = isOwner
        ? \`<button class="button danger" type="button" data-cancel="\${escapeHtml(room.id)}">Cancelar sala</button>\`
        : \`<button class="button primary" type="button" data-join="\${escapeHtml(room.id)}"\${battleIsActive ? " disabled" : ""}>Entrar</button>\`;
      const team = room.team.map(member =>
        \`<div class="room-team-member"><img src="/api/rpg/characters/\${Number(member.characterId)}/image" alt="" loading="lazy" onerror="this.remove()"><span><strong>\${escapeHtml(member.name)}</strong><small>Nv. \${Number(member.level)}</small></span></div>\`
      ).join("");
      return \`<article class="room-card"><div><strong>\${escapeHtml(room.ownerName)} · Sala aberta</strong><small>Expira em cerca de \${remainingMinutes} min.</small><div class="room-team-cards" aria-label="Equipe adversária">\${team}</div></div>\${action}</article>\`;
    }).join("") : '<div class="empty-state">Nenhuma sala aberta neste grupo. Crie uma e convide alguém para entrar.</div>';
    list.querySelectorAll("[data-join]").forEach(button => button.addEventListener("click", async event => {
      const actionButton = event.currentTarget;
      actionButton.disabled = true;
      try {
        const result = await request("room.join", { roomId: button.dataset.join });
        activeBattle = result.battle;
        battleEvents = ["A batalha começou."];
        await loadState();
        activeBattle = result.battle;
        renderBattle();
        setNotice("Batalha iniciada!");
      } catch (error) { showError(error); actionButton.disabled = false; }
    }));
    list.querySelectorAll("[data-cancel]").forEach(button => button.addEventListener("click", async event => {
      const actionButton = event.currentTarget;
      actionButton.disabled = true;
      try {
        await request("room.cancel", { roomId: button.dataset.cancel });
        await loadState();
        setNotice("Sala cancelada.");
      } catch (error) { showError(error); actionButton.disabled = false; }
    }));
  }
  function renderBattles() {
    renderBattle();
    renderRooms();
  }
  async function poll() {
    if (page !== "batalhas" || !hasCurrentContext) return;
    try {
      await loadState();
    } catch (error) { showError(error); }
  }
  function setup() {
    if (page === "catalogo") loadPublicCatalog();
    const catalogGrid = document.getElementById("catalogGrid");
    catalogGrid?.addEventListener("click", event => {
      const tile = event.target.closest("[data-character-view]");
      if (tile) openCharacterCard(Number(tile.dataset.characterView));
    });
    document.getElementById("teamPanel")?.addEventListener("click", event => {
      const tile = event.target.closest("[data-character-view]");
      if (tile) openCharacterCard(Number(tile.dataset.characterView));
    });
    const catalogLoadMore = document.getElementById("catalogLoadMore");
    catalogLoadMore?.addEventListener("click", loadMoreCatalog);
    const resetCatalog = () => {
      catalogVisibleCount = 10;
      renderCatalog();
    };
    document.getElementById("catalogBaseFilter")?.addEventListener("change", resetCatalog);
    document.getElementById("catalogRarityFilter")?.addEventListener("change", resetCatalog);
    const characterDialog = document.getElementById("characterCardDialog");
    const flipCard = document.getElementById("rpgFlipCard");
    characterDialog?.querySelector(".character-dialog-close")?.addEventListener("click", () => characterDialog.close());
    characterDialog?.addEventListener("click", event => {
      if (event.target === characterDialog) characterDialog.close();
    });
    flipCard?.addEventListener("click", flipCharacterCard);
    flipCard?.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      flipCharacterCard();
    });
    document.getElementById("characterDialogActions")?.addEventListener("click", async event => {
      const ascendButton = event.target.closest("[data-ascend-choice]");
      if (ascendButton) {
        await performAscension(Number(ascendButton.dataset.ascendChoice), ascendButton);
        return;
      }
      const button = event.target.closest("[data-initial-choice]");
      if (!button) return;
      button.disabled = true;
      try {
        await request("initial", { characterId: Number(button.dataset.initialChoice) });
        characterDialog?.close();
        await loadState();
        if (!state) return;
        setNotice("Personagem inicial escolhido.");
      } catch (error) {
        showError(error);
        button.disabled = false;
      }
    });
    const teamReplacementDialog = document.getElementById("teamReplacementDialog");
    teamReplacementDialog?.addEventListener("click", event => {
      const cancelButton = event.target.closest("[data-cancel-team-replacement]");
      if (cancelButton || event.target === teamReplacementDialog) {
        teamReplacementDialog.close();
        return;
      }
      const replacementButton = event.target.closest("[data-replace-team-id]");
      if (!replacementButton) return;
      const panel = document.getElementById("teamPanel");
      const inputs = [...(panel?.querySelectorAll(".team-choice") || [])];
      const replacementInput = inputs.find(input =>
        Number(input.value) === Number(replacementButton.dataset.replaceTeamId)
      );
      const additionInput = inputs.find(input =>
        Number(input.value) === pendingTeamAdditionId
      );
      if (!replacementInput || !additionInput) {
        setNotice("Não foi possível aplicar a substituição. Atualize a tela e tente novamente.", true);
        teamReplacementDialog.close();
        return;
      }
      const replacedId = Number(replacementInput.value);
      const addedId = Number(additionInput.value);
      replacementInput.checked = false;
      replacementInput.closest(".team-catalog-entry")?.classList.remove("selected");
      additionInput.checked = true;
      additionInput.closest(".team-catalog-entry")?.classList.add("selected");
      teamSelectionOrder = teamSelectionOrder.filter(id => id !== replacedId && id !== addedId);
      teamSelectionOrder.push(addedId);
      const replacedName = state?.ownedCharacters?.find(item =>
        Number(item.id) === Number(replacementInput.value)
      )?.character.nome;
      const addedName = state?.ownedCharacters?.find(item =>
        Number(item.id) === pendingTeamAdditionId
      )?.character.nome;
      updateTeamSelectionCount(panel);
      teamReplacementDialog.close();
      setNotice(\`\${addedName} substituiu \${replacedName}. Salve a equipe para aplicar a alteração.\`);
    });
    teamReplacementDialog?.addEventListener("close", () => {
      pendingTeamAdditionId = null;
    });
    document.getElementById("createRoom")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await request("room.create");
        await loadState();
        setNotice("Sala criada. Ela ficará disponível por até 30 minutos.");
      } catch (error) { showError(error); button.disabled = false; }
    });
    if (hasCurrentContext) {
      loadState();
    } else {
      renderPageState();
    }
    if (page === "batalhas" && hasCurrentContext) {
      pollTimer = window.setInterval(() => {
        if (Date.now() - lastRoomPoll > 2500) {
          lastRoomPoll = Date.now();
          poll();
        }
      }, 4000);
    }
  }
  setup();
})();
</script>
</body>
</html>`;
}

module.exports = { renderPage, PAGES };
