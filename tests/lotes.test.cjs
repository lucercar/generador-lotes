const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const vm = require('node:vm')

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]

function iniciarEn(fecha) {
  const elementos = {}
  class FechaFija extends Date {
    constructor(...args) {
      super(...(args.length ? args : [fecha.getTime()]))
    }
  }
  const contexto = vm.createContext({
    Date: FechaFija,
    document: {
      getElementById(id) {
        return elementos[id] ??= {}
      }
    },
    setInterval() {}
  })
  vm.runInContext(script, contexto)
  return { elementos, contexto }
}

function generarEn(fecha) {
  return iniciarEn(fecha).elementos
}

test('la quinta semana de P13 mantiene el lote 653 de domingo a sábado', () => {
  const letras = ['G', 'A', 'B', 'C', 'D', 'E', 'F']
  for (let dia = 0; dia < 7; dia++) {
    for (const [hora, turno] of [[6, 'M'], [12, 'M'], [18, 'N'], [23, 'N']]) {
      const fecha = new Date(2026, 11, 27 + dia, hora)
      assert.equal(generarEn(fecha).lote.innerText, `653${letras[dia]}${turno}MER41`, fecha.toString())
    }
  }
})

test('el cambio de semana y año ocurre el domingo a las 06:00', () => {
  const casos = [
    [new Date(2026, 11, 27, 5, 59, 59), '652FNMER41'],
    [new Date(2026, 11, 27, 6), '653GMMER41'],
    [new Date(2027, 0, 3, 5, 59, 59), '653FNMER41'],
    [new Date(2027, 0, 3, 6), '701GMMER41'],
    [new Date(2027, 0, 4, 6), '701AMMER41']
  ]
  for (const [fecha, esperado] of casos) {
    assert.equal(generarEn(fecha).lote.innerText, esperado, fecha.toString())
  }
})

test('el 1 de enero conserva la fecha de producción y el año de lote correspondiente', () => {
  const resultado = generarEn(new Date(2027, 0, 1, 6))
  assert.equal(resultado.lote.innerText, '653EMMER41')
  assert.equal(resultado.fechaProd.innerText, 'Fecha producción: ' + new Date(2027, 0, 1).toLocaleDateString())
  const vencimiento = new Date(2027, 0, 1)
  vencimiento.setDate(vencimiento.getDate() + 480)
  assert.equal(resultado.vencimiento.innerText, 'Vencimiento: ' + vencimiento.toLocaleDateString())
})

test('se conserva el ejemplo de lote del 01/04/2026 y los cambios de turno', () => {
  assert.equal(generarEn(new Date(2026, 3, 1, 10, 53)).lote.innerText, '614CMMER41')
  assert.equal(generarEn(new Date(2026, 3, 1, 17, 59, 59)).lote.innerText, '614CMMER41')
  assert.equal(generarEn(new Date(2026, 3, 1, 18)).lote.innerText, '614CNMER41')
})

test('los períodos cambian cada cuatro semanas y P13 admite la semana 53', () => {
  const casos = [
    [new Date(2026, 0, 24, 6), 'P1W4'],
    [new Date(2026, 0, 25, 6), 'P2W1'],
    [new Date(2026, 11, 26, 6), 'P13W4'],
    [new Date(2026, 11, 27, 6), 'P13W5'],
    [new Date(2027, 0, 2, 6), 'P13W5'],
    [new Date(2027, 0, 3, 5, 59, 59), 'P13W5'],
    [new Date(2027, 0, 3, 6), 'P1W1']
  ]
  for (const [fecha, esperado] of casos) {
    assert.equal(generarEn(fecha).calendario.innerText, esperado, fecha.toString())
  }
})

test('la fecha elegida suma 480 días y el resultado persiste mientras se actualiza el lote', () => {
  const { elementos, contexto } = iniciarEn(new Date(2027, 0, 1, 5))
  const original = elementos.vencimiento.innerText
  const lote = elementos.lote.innerText
  elementos.fechaProduccionPrueba = { value: '2026-05-25', setCustomValidity() {} }
  elementos.pruebaVencimiento = { hidden: false }
  elementos.probarVencimiento = { setAttribute() {}, focus() {} }
  vm.runInContext('probarVencimiento()', contexto)
  const esperado = 'Vencimiento: 17/09/2027'
  assert.equal(elementos.resultadoVencimiento.innerText, esperado)
  assert.equal(elementos.resultadoVencimiento.hidden, false)
  vm.runInContext('generar()', contexto)
  assert.equal(elementos.resultadoVencimiento.innerText, esperado)
  assert.equal(elementos.vencimiento.innerText, original)
  assert.equal(elementos.lote.innerText, lote)
  vm.runInContext('restablecerVencimiento()', contexto)
  assert.equal(elementos.vencimiento.innerText, original)
  assert.equal(elementos.pruebaVencimiento.hidden, true)
  assert.equal(elementos.resultadoVencimiento.hidden, true)
})

test('se rechazan fechas vacías, inexistentes o en un formato incorrecto', () => {
  const { elementos, contexto } = iniciarEn(new Date(2026, 9, 23, 12))
  const original = elementos.vencimiento.innerText
  for (const value of ['', '2026-02-30', '2026-13-01', '2026-02-29', '0000-01-01', '25/5/2026']) {
    let error = ''
    elementos.fechaProduccionPrueba = {
      value,
      setCustomValidity(mensaje) { error = mensaje },
      reportValidity() {}
    }
    vm.runInContext('probarVencimiento()', contexto)
    assert.ok(error, value)
    assert.equal(elementos.vencimiento.innerText, original)
    assert.equal(elementos.resultadoVencimiento.hidden, true)
  }
})

test('la fecha ingresada se usa tal cual incluso antes de las 06:00', () => {
  for (const hora of [5, 6, 12, 23]) {
    const { elementos, contexto } = iniciarEn(new Date(2026, 9, 23, hora))
    elementos.fechaProduccionPrueba = { value: '2026-05-25', setCustomValidity() {} }
    vm.runInContext('probarVencimiento()', contexto)
    assert.equal(elementos.resultadoVencimiento.innerText, 'Vencimiento: 17/09/2027')
  }
})
