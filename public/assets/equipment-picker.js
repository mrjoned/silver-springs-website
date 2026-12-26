(function () {
  'use strict';

  const groups = {
    Armor: ['Helmets', 'Chestplates', 'Leggings', 'Boots', 'Elytra', 'Shields'],
    Weapons: ['Swords', 'Axes', 'Bows', 'Crossbows', 'Tridents', 'Maces', 'Spears'],
    Tools: ['Pickaxes', 'Shovels', 'Hoes', 'Shears', 'Fishing Rods', 'Flint and Steel'],
    Other: ['Spyglass', 'Goat Horns'],
  };
  const groupFor = new Map(Object.entries(groups).flatMap(([group, items]) => items.map(item => [item, group])));
  const key = 'sss-equipment-picker-v1';
  const memoryKey = Symbol.for(key);
  const eventName = 'sss:equipment-selection';
  let host = window;
  try {
    if (window.parent.document) host = window.parent;
  } catch (_) {}

  function readSelection() {
    if (typeof host[memoryKey] === 'string') return host[memoryKey];
    try { return sessionStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function rememberSelection(item) {
    host[memoryKey] = item;
    try { sessionStorage.setItem(key, item); } catch (_) {}
    host.dispatchEvent(new Event(eventName));
  }

  function mount(root, onChange) {
    const counts = new Map();
    let equipment = '';
    let category = 'Armor';
    let choices = new Map();
    const groupOf = item => groupFor.get(item) || 'Other';
    root.classList.add('equipment-picker');
    root.innerHTML = '<div class="equipment-categories" role="group" aria-label="Equipment groups"></div>' +
      '<div class="equipment-types" role="group" aria-label="Equipment types"></div>' +
      '<div class="equipment-selection"><span role="status"></span><button type="button" data-clear-equipment hidden>Change / Clear Equipment</button></div>';
    const categoryList = root.querySelector('.equipment-categories');
    const itemList = root.querySelector('.equipment-types');
    const status = root.querySelector('[role="status"]');
    const clear = root.querySelector('[data-clear-equipment]');

    function button(label, name, pressed) {
      const node = document.createElement('button');
      node.type = 'button';
      node.textContent = label;
      node.dataset[name] = label;
      node.setAttribute('aria-pressed', String(pressed));
      return node;
    }

    function render() {
      categoryList.replaceChildren(...[...choices.keys()].map(name => button(name, 'gearGroup', category === name)));
      itemList.replaceChildren(...(choices.get(category) || []).map(item => {
        const node = button(item, 'gearItem', equipment === item);
        const count = counts.get(item);
        const small = document.createElement('small');
        small.textContent = count + (count === 1 ? ' enchantment' : ' enchantments');
        node.append(small);
        return node;
      }));
      status.textContent = equipment ? equipment + ' selected' : '';
      clear.hidden = !equipment;
    }

    function sync(notify) {
      const saved = readSelection();
      const next = counts.has(saved) ? saved : '';
      const changed = next !== equipment;
      equipment = next;
      if (equipment && changed) category = groupOf(equipment);
      if (!choices.has(category)) category = choices.keys().next().value;
      render();
      if (changed && notify) onChange(equipment);
      return equipment;
    }

    root.addEventListener('click', event => {
      const target = event.target.closest('button');
      if (!target) return;
      if (target.dataset.gearGroup) {
        category = target.dataset.gearGroup;
        render();
        [...categoryList.children].find(node => node.dataset.gearGroup === category)?.focus({ preventScroll: true });
      } else if (target.dataset.gearItem || target === clear) {
        const focusItem = target.dataset.gearItem || equipment;
        rememberSelection(target.dataset.gearItem || '');
        ([...itemList.children].find(node => node.dataset.gearItem === focusItem) ?? categoryList.firstElementChild)
          ?.focus({ preventScroll: true });
      }
    });
    const onSelection = () => sync(true);
    host.addEventListener(eventName, onSelection);
    window.addEventListener('pagehide', event => {
      if (!event.persisted) host.removeEventListener(eventName, onSelection);
    });

    return {
      update(data) {
        counts.clear();
        for (const item of data.items || []) counts.set(item, 0);
        for (const entry of data.enchantments) {
          for (const item of new Set(entry.items || [])) counts.set(item, (counts.get(item) || 0) + 1);
        }
        choices = new Map(Object.entries(groups).map(([group, items]) => [
          group, items.filter(item => counts.has(item)),
        ]));
        const extras = [...counts.keys()].filter(item => !groupFor.has(item)).sort();
        choices.get('Other').push(...extras);
        choices = new Map([...choices].filter(([, items]) => items.length));
        return sync(false);
      },
    };
  }

  window.SSSEquipmentPicker = { mount, groups };
})();
