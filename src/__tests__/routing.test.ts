import {test} from 'node:test';
import assert from 'node:assert/strict';
import {answerText, claudeOptions, isChoice, isRoute, modelCatalog, readRouting, resolveRoute, runModel, transcriptionOptions} from '../routing';
test('solo versiones compatibles en las 11 rutas de IA', () => {
  assert.equal(Object.keys(modelCatalog).length, 11);
  for (const key of Object.keys(modelCatalog)) {
    assert.ok(isRoute(key));
    const [first, second] = modelCatalog[key];
    assert.equal(resolveRoute(key,readRouting()).model,first);
    assert.equal(resolveRoute(key,readRouting({choices:{[key]:second}})).backup,first);
    assert.notEqual(first, second);
  }
  assert.ok(!isRoute('constructor') && !isChoice('chat','gpt-image-1'));
  assert.deepEqual(readRouting({choices:{chat:'arbitrary',image:'gpt-image-1'}}).choices,{});
});
test('respeta parámetros por versión y une texto fragmentado',()=>{
  assert.equal(answerText([{type:'thinking',text:'privado'},{type:'text',text:'{"a"'},{type:'text',text:':2}'}]),'{"a":2}');
  assert.deepEqual(claudeOptions('claude-haiku-4-5'),{model:'claude-haiku-4-5'});
  assert.deepEqual(claudeOptions('claude-sonnet-5-5').output_config,{effort:'low'});
  assert.equal(transcriptionOptions('gpt-4o-mini-transcribe').language,'es');
  assert.deepEqual(transcriptionOptions('gpt-transcribe').languages,['es']);
});
test('un solo respaldo, también con la selección invertida', async ()=>{
  const called:string[]=[];
  const r=await runModel('wa_vision',async()=>({version:3,choices:{wa_vision:'claude-haiku-4-5'}}),async m=>{
    called.push(m);if(called.length===1)throw {status:529}; return 'listo';
  });
  assert.deepEqual(called,['claude-haiku-4-5','claude-haiku-5-5']);
  assert.equal(r.info.model,called[1]);assert.equal(r.info.primaryStatus,529);assert.equal(r.info.version,3);
  assert.ok(r.info.latencyMs>=0 && r.info.backupUsed);
});
test('sin reintento por permisos, validación o falta de crédito',async()=>{
  for (const err of [{status:403},{status:401},{status:400},{status:429,code:'insufficient_quota'},{status:500}]) {
    let calls=0;
    await assert.rejects(()=>runModel('chat',async()=>({}),async()=>{calls++;throw err;}));
    assert.equal(calls,err.status===500?2:1);
  }
});
