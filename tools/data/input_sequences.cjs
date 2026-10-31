/* Edges are applied before update(dt). Held keys persist, including rejected requests.
 * Expectations follow existing action priorities/timings, not new gameplay rules. */
const heldSwitch = (id, held) => ({id, steps:[
  {label:'start rifle fire',dt:1,...held,expect:{shots:1,action:'shoot_stand_primary'}},
  {label:'switch suppresses held fire',dt:99,down:['two'],expect:{shots:1,lock:'switch_to_secondary',weapon:'tactical_pistol'}},
  {label:'repeat key cannot restart switch',dt:239,down:['two'],expect:{shots:1,lock:'switch_to_secondary',events:{'switch_to_secondary/enter':1}}},
  {label:'held fire resumes at switch completion',dt:1,up:['two'],expect:{shots:2,lock:null,action:'shoot_stand_secondary'}},
  {label:'pistol cooldown is respected',dt:209,expect:{shots:2}},
  {label:'pistol fires at its next interval',dt:1,expect:{shots:3}},
  {label:'release stops subsequent fire',dt:420,up:['space'],mouse:false,expect:{shots:3,action:'idle_armed_secondary'}}
]});
module.exports = [
  heldSwitch('held_space_switch', {down:['space']}),
  heldSwitch('held_mouse_switch', {mouse:true}),
  {id:'release_during_switch',steps:[
    {label:'fire then request pistol',dt:1,down:['space'],expect:{shots:1}},
    {label:'start switch',dt:1,down:['two'],expect:{lock:'switch_to_secondary'}},
    {label:'release attack during lock',dt:100,up:['space','two'],expect:{shots:1,lock:'switch_to_secondary'}},
    {label:'no deferred shot on completion',dt:140,expect:{shots:1,action:'idle_armed_secondary',lock:null}},
    {label:'fresh press fires once',dt:1,down:['space'],expect:{shots:2,weapon:'tactical_pistol'}}
  ]},
  {id:'reload_interrupted_while_firing',steps:[
    {label:'held rifle fire and movement',dt:1,down:['space','right'],expect:{shots:1,speed:315}},
    {label:'reload blocks fire and movement',dt:49,down:['r'],expect:{lock:'reload_primary',shots:1,speed:0}},
    {label:'hit cancels reload and allows existing hit movement',dt:200,down:['h'],expect:{hp:95,lock:'hit_light',shots:1,speed:315,events:{'reload_primary/cancel':1}}},
    {label:'held reload repeat does not queue',dt:209,down:['r'],up:['h'],expect:{lock:'hit_light',shots:1}},
    {label:'held attack resumes after hit',dt:1,expect:{lock:null,shots:2,action:'shoot_run_primary',events:{'reload_primary/complete':0,'hit_light/complete':1}}},
    {label:'cancelled reload never completes later',dt:1000,up:['space','r','right'],expect:{shots:2,lock:null,events:{'reload_primary/complete':0}}}
  ]},
  {id:'rejected_reload_requires_fresh_press',steps:[
    {label:'start hit',dt:1,down:['h'],expect:{hp:95,lock:'hit_light'}},
    {label:'reload rejected during hit',dt:1,down:['r'],up:['h'],expect:{lock:'hit_light',events:{'reload_primary/enter':0}}},
    {label:'held rejected key does not start after unlock',dt:209,down:['r'],expect:{lock:null,events:{'reload_primary/enter':0}}},
    {label:'release clears held key',dt:0,up:['r'],expect:{lock:null}},
    {label:'fresh reload starts normally',dt:1,down:['r'],expect:{lock:'reload_primary',events:{'reload_primary/enter':1}}}
  ]},
  {id:'death_and_revive_with_held_inputs',steps:[
    {label:'running fire before death',dt:1,down:['right','space'],expect:{shots:1,speed:315}},
    {label:'death suppresses fire and movement',dt:10,down:['k'],expect:{dead:true,hp:0,lock:'death',shots:1,speed:0}},
    {label:'dead input cannot change weapon or combo',dt:1,down:['two','r','shift','f','c','j'],expect:{dead:true,hp:0,weapon:'compact_rifle',combo:0,shots:1}},
    {label:'death terminal state remains protected',dt:899,up:['k','r','shift','f','c','j'],expect:{dead:true,lock:null,speed:0,shots:1}},
    {label:'revive begins',dt:1,down:['l'],expect:{dead:true,lock:'revive'}},
    {label:'revive stays protected until boundary',dt:719,down:['two'],expect:{dead:true,hp:0,weapon:'compact_rifle',speed:0,shots:1}},
    {label:'revive restores movement without queued switch',dt:1,up:['l'],expect:{dead:false,hp:100,stance:'unarmed',lock:null,speed:315,shots:1,events:{'revive/revive':1,'switch_to_secondary/enter':0}}},
    {label:'release previously rejected switch',dt:0,up:['two'],expect:{stance:'unarmed'}},
    {label:'fresh switch is accepted',dt:1,down:['two'],expect:{lock:'switch_to_secondary',speed:0}},
    {label:'movement and held attack resume on new weapon',dt:240,up:['two'],expect:{action:'shoot_run_secondary',shots:2,speed:315,events:{'revive/revive':1}}}
  ]},
  {id:'charge_cancelled_with_held_attack',steps:[
    {label:'charge blocks automatic shots',dt:1,down:['c','space'],expect:{lock:'charged_shot_primary',shots:0}},
    {label:'hit before charge event cancels it',dt:799,down:['j'],up:['c'],expect:{hp:88,lock:'hit_heavy',shots:0,events:{'charged_shot_primary/cancel':1,'charged_shot_primary/fire':0}}},
    {label:'hit still blocks held attack',dt:389,up:['j'],expect:{shots:0,lock:'hit_heavy'}},
    {label:'ordinary fire resumes after hit',dt:1,expect:{shots:1,lock:null,events:{'charged_shot_primary/fire':0}}},
    {label:'cancelled charge never emits delayed shot',dt:1000,up:['space'],expect:{shots:1,events:{'charged_shot_primary/fire':0,'charged_shot_primary/complete':0}}}
  ]},
  {id:'charge_completion_with_held_attack',steps:[
    {label:'start charge while attack held',dt:1,down:['c','space'],expect:{shots:0,lock:'charged_shot_primary'}},
    {label:'before charge event',dt:799,up:['c'],expect:{shots:0}},
    {label:'boundary fires charge but not a duplicate ordinary shot',dt:1,expect:{shots:1,lock:null,events:{'charged_shot_primary/fire':1,'charged_shot_primary/complete':1}}},
    {label:'charge preserves rifle cooldown',dt:117,expect:{shots:1}},
    {label:'ordinary held fire resumes after cooldown',dt:1,expect:{shots:2}}
  ]},
  {id:'held_melee_rejects_switch_until_fresh_press',steps:[
    {label:'equip knife through input',dt:1,down:['three'],expect:{lock:'switch_to_melee'}},
    {label:'knife ready',dt:240,up:['three'],expect:{stance:'melee',lock:null}},
    {label:'held attack starts full swing',dt:1,down:['space'],expect:{lock:'melee_slash_1',shots:0}},
    {label:'switch rejected during swing',dt:100,down:['two'],expect:{weapon:'combat_knife',lock:'melee_slash_1'}},
    {label:'held attack starts next swing after completion',dt:210,expect:{lock:'melee_slash_1',events:{'melee_slash_1/enter':2,'melee_slash_1/complete':1,'switch_to_secondary/enter':0}}},
    {label:'released attack finishes without new swing or queued switch',dt:310,up:['space','two'],expect:{lock:null,weapon:'combat_knife',events:{'melee_slash_1/enter':2,'switch_to_secondary/enter':0}}},
    {label:'fresh pistol switch accepted',dt:1,down:['two'],expect:{lock:'switch_to_secondary',weapon:'tactical_pistol',shots:0}}
  ]},
  {id:'independent_movement_and_aim',steps:[
    {label:'move right while aiming left',dt:1,down:['right'],aim:'left',expect:{direction:'left',action:'run_armed_primary',speed:315}},
    {label:'backward fire keeps independent aim',dt:1,down:['space'],expect:{direction:'left',action:'shoot_run_primary',shots:1,speed:315}},
    {label:'diagonal strafe has normalized speed',dt:1,up:['right','space'],down:['up','left'],aim:'right',expect:{direction:'right',action:'run_armed_primary',speed:315}},
    {label:'holster locks movement',dt:1,down:['x'],expect:{lock:'holster_weapon',speed:0}},
    {label:'unarmed direction follows movement rather than pointer',dt:280,up:['x'],expect:{direction:'up_left',action:'run_unarmed',speed:315,shots:1}},
    {label:'opposing horizontal keys cancel only that axis',dt:1,down:['right'],expect:{direction:'up',speed:315}},
    {label:'all opposing movement cancels',dt:1,down:['down'],expect:{action:'idle_unarmed',speed:0}}
  ]},
  {id:'shift_melee_combo_and_interrupt',steps:[
    {label:'shift F resolves to melee dash',dt:1,down:['shift','f'],expect:{lock:'melee_dash_slash',combo:1,speed:860,events:{'dash/cancel':1,'melee_dash_slash/enter':1}}},
    {label:'repeat F does not restart or advance combo',dt:100,down:['f'],expect:{lock:'melee_dash_slash',combo:1}},
    {label:'hit interrupts before melee window',dt:1,down:['j'],up:['shift','f'],expect:{lock:'hit_heavy',combo:1,speed:0,events:{'melee_dash_slash/cancel':1}}},
    {label:'hit completes without future dash attack',dt:390,up:['j'],expect:{lock:null,events:{'melee_dash_slash/hit':0,'melee_dash_slash/complete':0}}},
    {label:'next accepted F advances the combo once',dt:1,down:['f'],expect:{lock:'melee_slash_2',combo:0}}
  ]}
];
