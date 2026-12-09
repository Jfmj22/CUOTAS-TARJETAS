# Contexto — App de cuotas compartidas (John y Leonel)

## Qué es
App web para llevar entre John y Leonel el control de tres deudas compartidas que se pagan **por mitades**:
dos compras diferidas en tarjetas de crédito de John y una deuda con Elite sin intereses.
John es quien paga las tarjetas; Leonel le envía su parte. La app registra los envíos, qué cuotas cubre cada uno y cuáles ya se pagaron al banco.

## Stack (igual que AromaVela)
- Frontend: HTML + CSS + JavaScript en módulos (sin build), **dividido en varios archivos**.
- Backend: **Supabase** (Auth + Postgres + RLS).
- Hosting: **Cloudflare Pages** conectado al repo de GitHub.
- Moneda: pesos colombianos, formato `$ 1.234.567` (es-CO), redondeo a pesos solo al mostrar.

## Usuarios
- Solo dos cuentas: **John** y **Leonel**. El registro de usuarios nuevos queda **desactivado** en Supabase.
- Las cuentas y contraseñas las crea John en el panel de Supabase (Authentication → Users). Nunca van en el código.
- John es administrador, pero **la interfaz no dice "admin" en ningún lado**: simplemente a él le aparecen las opciones de edición.

### Permisos
| Acción | John | Leonel |
|---|---|---|
| Ver todo (cuotas, envíos, resumen de ambos) | Sí | Sí |
| Registrar sus propios envíos y cubrir sus mitades | Sí | Sí |
| Corregir o borrar envíos/coberturas de cualquiera | Sí | Solo los suyos |
| Marcar cuota como **pagada al banco** | Sí | No |
| Cambiar tasas, intereses, fechas, datos de créditos | Sí | No |

Los permisos se aplican con **RLS en Supabase**, no solo ocultando botones.

## Créditos (datos iniciales)
Todas las cuotas se dividen **50/50** entre John y Leonel.

| Crédito | Tarjeta | Monto | Cuotas | Compra | Corte / pago | Primera cuota | Tasa |
|---|---|---|---|---|---|---|---|
| Compra 3M | AmEx Bancolombia *3053 | $3.000.000 | 36 | 27-sep-2026 (MERCADOPAGO) | Corte ~15, pago ~día 2 | 3-nov-2026 | Variable |
| Compra 6M | Mastercard Bancolombia *5219 | $6.000.000 | 36 | 27-sep-2026 (GRUPO ALIANZA) | Corte ~30, pago ~día 19 | 19-oct-2026 | Variable |
| Elite | — | $3.000.000 | 36 | — | Pago ~día 2 | 2-feb-2027 (**provisional**) | 0 % |

### Cómo se calcula cada cuota
- Capital fijo = monto / 36 (3M: $83.333,33 · 6M: $166.666,67 · Elite: $83.333,33). La **última cuota ajusta** los centavos para que el capital sume exacto el monto.
- Saldo antes de la cuota n = monto − capital × (n − 1).
- Interés de la cuota = saldo antes × tasa mensual de esa cuota.
- **Excepción, cuota 1:** el banco solo cobra los días entre la compra y el primer corte. El interés de la cuota 1 se guarda como **valor manual** (editable por John):
  - 3M: 18 días → estimado $38.079 (3.000.000 × 2,1155 % × 18/30).
  - 6M: 3 días → estimado $12.956 (6.000.000 × 2,1593 % × 3/30).
- Total cuota = capital + interés. **Mitad por persona** = total / 2.
- Elite: sin interés, mitad = $41.666,67 por persona.

### Tasas
- **Tasa por defecto: 2,1593 % mensual (29,2215 % EA)**, la más alta registrada en las dos tarjetas. Se usa para proyectar todas las cuotas futuras.
- Cada cuota guarda su propia tasa. Las que ya cobró el banco quedan con su tasa real:
  - 3M cuota 1: 2,1155 % · 3M cuota 2: 2,1003 %
  - 6M cuota 1: 2,1593 % (cuota 2 sin extracto revisado: usar 2,1593 %)
- John puede cambiar la tasa de una cuota (cuando llega un extracto) o la tasa por defecto de un crédito; las cuotas afectadas se recalculan.

### Fechas
- Cada crédito guarda `fecha_primera_cuota` y `dia_pago`. Las 36 fechas se generan mes a mes desde la primera.
- Si John cambia la fecha de la primera cuota (caso Elite), **todas las cuotas se recorren** desde ahí.
- John puede ajustar a mano la fecha de una cuota puntual (el banco a veces cambia el día).

## Estado inicial (9-dic-2026): se organiza desde cero
- John ya pagó al banco: 3M cuotas 1 y 2 (3-nov y 2-dic) y 6M cuotas 1 y 2 (19-oct y 19-nov). Esas cuotas arrancan marcadas como **pagadas al banco**.
- **No se precargan coberturas.** Cada uno registra los envíos/aportes que ha hecho desde el principio (con su fecha real, o uno solo con el total) y cubre las cuotas desde la cuota 1. Así el control queda completo desde la primera cuota.
- Próximas: 6M cuota 3 (~19-dic-2026) y 3M cuota 3 (~2-ene-2027).

### Base: mitad por persona (cuotas ya vencidas y próximas)
| Cuota | Fecha | Total cuota | Mitad por persona |
|---|---|---|---|
| 6M #1 | 19-oct-2026 | $179.622 | $89.811 |
| 3M #1 | 3-nov-2026 | $121.412 | $60.706 |
| 6M #2 | 19-nov-2026 | $292.626 | $146.313 |
| 3M #2 | 2-dic-2026 | $144.592 | $72.296 |
| **Debía cada uno a hoy** | | | **$369.126** |
| 6M #3 | ~19-dic-2026 | $289.027 | $144.514 |
| 3M #3 | ~2-ene-2027 | $144.514 | $72.257 |

Cuota 1 de cada tarjeta = interés estimado por días (editable). Totales proyectados a 2,1593 %: 3M ≈ $4.169.991 (mitad $2.084.995) · 6M ≈ $8.280.221 (mitad $4.140.110) · Elite $3.000.000 (mitad $1.500.000).

### Repartir automáticamente
Además del chuleo manual, botón **"Repartir mi saldo"**: cubre las mitades pendientes en orden (primero las ya pagadas al banco, luego por fecha) hasta donde alcance el saldo, y muestra en cuál paró y cuánto falta para cubrirla. Antes de guardar muestra un resumen para confirmar.

## Funcionamiento: envíos, saldo y coberturas
1. Un usuario registra un **envío/aporte** (monto, fecha, nota opcional). Cuenta de inmediato, **sin confirmación** de John.
2. **Saldo disponible** del usuario = suma de sus envíos − suma de sus coberturas.
3. Ve su lista de **mitades pendientes**, mezclando los tres créditos, ordenada así:
   1. Primero las cuotas que John **ya pagó al banco** y a las que les falta la mitad de ese usuario (con aviso "John ya la pagó, te falta cubrir tu mitad: $X").
   2. Después el resto, por fecha.
4. **Chulea** una mitad para cubrirla: se descuenta su valor completo del saldo.
5. Si el saldo no alcanza, **no deja chulear** y muestra: "Te faltan $X para cubrir esta cuota". No hay coberturas parciales.
6. Lo que sobre queda como **saldo a favor** para el siguiente envío.
7. Si una tasa cambia después de cubrir una mitad, la diferencia aparece como ajuste pendiente (o a favor) de esa cuota.

### Dos estados por cuota (independientes)
- **Cubierta**: barra partida en dos (mitad John / mitad Leonel); cada mitad se pone verde cuando ese usuario la cubre.
- **Pagada al banco**: solo John la marca (con fecha). Si la marca y falta la mitad de Leonel, John ve "Leonel te debe su mitad: $X".

## Pantallas
- **Login** (correo + contraseña).
- **Inicio**: saldo disponible, total aportado, lo que le falta, próxima cuota con fecha, y si está al día. A John además: resumen de Leonel (envíos recientes, deuda pendiente con él, cuotas pagadas al banco sin cubrir).
- **Cuotas**: lista de mitades pendientes para chulear (flujo de arriba).
- **Créditos**: tabla de cada crédito (n.º, fecha, capital, tasa, interés, total, mitad, barra de cobertura, pagada al banco). Opciones de edición solo para John.
- **Movimientos**: historial de envíos y coberturas de ambos, con filtro por usuario.
- Diseño móvil primero (se usa desde el celular).

## Estructura de archivos propuesta
```
index.html
css/estilos.css
js/config.js         // URL y anon key de Supabase
js/supabase.js       // cliente
js/auth.js           // login, sesión, saber si es John
js/calculos.js       // cuotas, intereses, saldos (funciones puras)
js/api.js            // lecturas/escrituras a Supabase
js/ui/inicio.js
js/ui/cuotas.js
js/ui/creditos.js
js/ui/movimientos.js
js/app.js            // router simple entre pantallas
supabase/schema.sql  // tablas, RLS y datos iniciales
docs/contexto.md
```

## Modelo de datos (Supabase)
- `perfiles` (id = auth.uid, nombre, es_admin bool)
- `creditos` (id, nombre, tarjeta, monto, num_cuotas, dia_pago, fecha_primera_cuota, tasa_defecto, con_interes)
- `cuotas` (id, credito_id, numero, fecha, tasa, interes_manual nullable, pagada_banco bool, fecha_pago_banco)
- `envios` (id, usuario_id, monto, fecha, nota, creado_en)
- `coberturas` (id, cuota_id, usuario_id, monto, creado_en) — único por (cuota_id, usuario_id)

Capital, interés y totales se calculan en `calculos.js` a partir de estos datos (no se guardan duplicados).

## Decisiones tomadas y por qué
- **Sin confirmación de envíos**: John lo pidió; él revisa el resumen de Leonel y corrige si hace falta.
- **Tasa por defecto la más alta (2,1593 %)**: mejor proyectar de más que quedarse corto; se ajusta con cada extracto.
- **Interés de la cuota 1 manual**: el Excel original cobraba un mes completo y el banco solo cobra los días hasta el primer corte (18 días AmEx, 3 días Mastercard).
- **Fechas corregidas**: el Excel ponía la 6M el día 16 desde noviembre; el extracto muestra pago el 19 desde octubre.
- **Elite por mitad**: son $3.000.000 en total, no $3.000.000 por persona como estaba en el Excel.
- **Sin coberturas parciales**: más simple de entender; la app dice cuánto falta.
- **Arranque desde cero (sin coberturas históricas)**: John quiere verificar con todo lo que Leonel ha enviado desde el principio qué cuotas quedaron cubiertas.

## Pendiente
- Confirmar la fecha real de inicio de Elite.
- Revisar tasas reales con los próximos extractos (6M cuota 2 en adelante, 3M cuota 3 en adelante).
- Crear las dos cuentas en Supabase y conectar Cloudflare Pages (pedir autorización a John antes de publicar).

## Estado de implementación (9-dic-2026)
Primera versión completa subida a `main`:
- `index.html`, `css/estilos.css`, `js/` (app, auth, api, calculos, config, supabase) y `js/ui/` (inicio, cuotas, creditos, movimientos, comun).
- `supabase/schema.sql`: tablas, RLS, créditos y 108 cuotas con tasas reales, intereses de cuota 1 y cuotas pagadas al banco.
- `supabase/usuarios.sql`: crea los perfiles de John (admin) y Leonel después de crear las cuentas.
- Inicio de sesión con usuario corto (`john` / `leonel`); la app arma el correo `usuario@cuotas.example.com` (dominio en `js/config.js`).
- Cálculos verificados con Node: a hoy cada uno debía $369.126; 500 mil cubren 4 cuotas y queda saldo de $130.874.

### Configuración pendiente (la hace John)
1. Supabase → nuevo proyecto → SQL Editor → correr `supabase/schema.sql`.
2. Authentication → Sign In / Providers → desactivar "Allow new users to sign up".
3. Authentication → Users → Add user: `john@cuotas.example.com` y `leonel@cuotas.example.com`, con contraseña y "Auto Confirm User".
4. SQL Editor → correr `supabase/usuarios.sql` (debe mostrar 2 filas).
5. Project Settings → API → copiar Project URL y anon key en `js/config.js` (Claude Code puede hacer este cambio).
6. Cloudflare Pages → conectar el repo `Jfmj22/CUOTAS-TARJETAS`, sin comando de build, carpeta de salida `/`.

### Notas
- El repo es público: el código no tiene contraseñas; la anon key es pública por diseño y los datos los protege RLS. Este archivo sí muestra montos y los últimos dígitos de las tarjetas; si John prefiere, puede poner el repo privado (Cloudflare Pages funciona igual).

### Nombres editables (9-dic-2026)
Cada usuario cambia su propio nombre con el botón "Nombre ✎" del encabezado (solo `perfiles.nombre`; RLS + `grant update (nombre)`). Si ya corriste `schema.sql`, corre `supabase/cambiar_nombres.sql` una vez. La etiqueta de cuotas ya pagadas dice "Pagada al banco".
