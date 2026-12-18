import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseVoice, isExtractionError} from '../parse';

test('dictado conserva céntimos, fecha y hora y normaliza confianza',()=>{
  const x=parseVoice('{"monto":35.9,"categoria":"alimentacion","hora":"20:14","fecha":"2026-11-03","confianza":0.9}');
  assert.ok(x && !isExtractionError(x));
  assert.equal(x.hora,'20:14:00');
  assert.equal(x.fecha,'2026-11-03');
  assert.equal(x.confianza,90);
  assert.equal(x.monto,35.9);
});
test('datos inválidos no terminan en el autoguardado',()=>{
  for(const bad of [{fecha:'2026-02-29'},{hora:'25:00'},{monto:0},{monto:-1},{monto:'mucho'}]) {
    assert.ok(isExtractionError(parseVoice(JSON.stringify({monto:2,categoria:'otros',...bad}))));
  }
});
