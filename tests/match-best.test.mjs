import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import test from "node:test";

const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
function app(language="past",values=new Map()){
  const nodes=new Map();
  const context=vm.createContext({
    cfg:{matchLanguage:language},LS_BEST:"matchgame.best.v4",
    localStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)},
    $:selector=>{if(!nodes.has(selector))nodes.set(selector,{});return nodes.get(selector);},
    pickChosen:deck=>deck.pairs,newBoard:()=>({miss:0}),
    renderInto(){},startTimer(){},startPlayLog(){},closePlayLog(){},showScreen(){},
    deck:{id:"saved-deck",pairs:[["be","was / were"],["go","went"]]}
  });
  const run=code=>vm.runInContext(code,context);
  run(html.slice(html.indexOf("function loadBest("),html.indexOf("let decks =")));
  run("let best=loadBest();");
  run(html.slice(html.indexOf("function matchBestKey("),html.indexOf("function makeCards(")));
  run(html.slice(html.indexOf("let soloG=null;"),html.indexOf('$("#btnQuit").onclick')));
  return {
    finish:seconds=>{
      context.seconds=seconds;
      run("startSolo(deck);soloG.finalT=seconds;finishSolo(soloG);");
      return {record:run("best[soloG.bestKey]"),message:nodes.get("#winBest").innerHTML,time:nodes.get("#winTime").textContent};
    }
  };
}

test("a slower replay within the rounded tenth must not repeatedly claim a new best",()=>{
  const game=app();
  assert.match(game.finish(10.06).message,/刷新最佳紀錄/);
  for(const seconds of [10.09,10.08,10.1,10.14]){
    const result=game.finish(seconds);
    assert.equal(result.record,10.1);
    assert.equal(result.time,"10.1");
    assert.doesNotMatch(result.message,/刷新最佳紀錄/,`${seconds} seconds is not a new displayed best`);
  }
});

test("only a strictly faster displayed time replaces the saved record",()=>{
  const game=app();
  game.finish(10.1);
  for(const seconds of [12,10.1,10.06])assert.doesNotMatch(game.finish(seconds).message,/刷新最佳紀錄/);
  const faster=game.finish(9.96);
  assert.equal(faster.record,10);
  assert.match(faster.message,/刷新最佳紀錄/);
  assert.doesNotMatch(game.finish(10.01).message,/刷新最佳紀錄/);
});

test("original, Chinese, past and participle records survive reopening and remain independent",()=>{
  const values=new Map();
  const languages=["original","zh","past","participle"];
  languages.forEach((language,index)=>app(language,values).finish(10+index));
  const stored=JSON.parse(values.get("matchgame.best.v4"));
  assert.deepEqual(stored,{"saved-deck":10,"saved-deck|match|zh":11,"saved-deck|match|past":12,"saved-deck|match|participle":13});
  for(const language of languages)assert.doesNotMatch(app(language,values).finish(20).message,/刷新最佳紀錄/);
  assert.deepEqual(JSON.parse(values.get("matchgame.best.v4")),stored);
});
