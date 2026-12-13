# Toy controls and presenters (dadeto-0rwq)

The input select sits in an arrow wrapper, while the backing field and its
managed widget are siblings of that wrapper. In a generated page, looking
inside the wrapper put forms in the dropdown and left old controls behind.
Use the nearest value cell and dispose the widget immediately following the
backing field before looking for nested inputs. Keep the selector values
stable when changing their display labels.

Exercise the registered methods on generated markup in
test/browser/toyMethodRendering.test.js. It runs both input orders and
checks disposal, plus all output choices and a non-ledger payload. The
duospace browser spec checks all modes at 320, 393 and 1056px. Rebuild
the browser modules with npm run build before inspecting the page. Running
only the generator can leave old handlers in public/core, and a cached
module can make an otherwise updated preview misleading.
