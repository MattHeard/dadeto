import { calculateCostRegistryEntry } from '/core/browser/cost-registry-core.js';

const form = document.querySelector('#calculator');
const input = document.querySelector('#json-input');
const output = document.querySelector('#json-output');
const error = document.querySelector('#calculation-error');

/** Calculate and display one JSON registry entry. */
function calculate() {
  try {
    const entry = calculateCostRegistryEntry(JSON.parse(input.value));
    output.value = JSON.stringify(entry, null, 2);
    error.textContent = '';
  } catch (failure) {
    output.value = '';
    error.textContent = failure.message;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  calculate();
});
calculate();
