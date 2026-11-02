

function renderPrisonView() {
  const prisonView = document.getElementById('prison-view');
  prisonView.innerHTML = `
    <h2>${prison.name}</h2>
    <p>Location: ${prison.location}</p>
    <p>Capacity: ${prison.capacity}</p>
    <p>Current Population: ${prison.currentPopulation}</p>
  `;
}

export {renderPrisonView};