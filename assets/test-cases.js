(function setupTestCaseFilters() {
  document.addEventListener('document-rendered', event => {
    if (event.detail.documentKind !== 'test-cases') return;

    const article = document.getElementById('doc-content');
    const search = document.getElementById('test-search');
    const moduleSelect = document.getElementById('test-module');
    const prioritySelect = document.getElementById('test-priority');
    const typeSelect = document.getElementById('test-type');
    const statusSelect = document.getElementById('test-status');
    const reset = document.getElementById('test-reset');
    const count = document.getElementById('test-count');

    const summaryTable = Array.from(article.querySelectorAll('table')).find(table => {
      const headings = Array.from(table.querySelectorAll('th')).map(cell => cell.textContent.trim());
      return headings.includes('编号') && headings.includes('关联 Scenario');
    });
    if (!summaryTable) {
      count.textContent = '总表缺失';
      return;
    }

    const records = new Map();
    summaryTable.querySelectorAll('tbody tr').forEach(row => {
      const cells = Array.from(row.cells).map(cell => cell.textContent.trim());
      if (cells.length < 6) return;
      const record = { id: cells[0], module: cells[1], priority: cells[2], type: cells[3], scenario: cells[4], status: cells[5], row };
      row.classList.add('test-summary-row');
      records.set(record.id, record);
    });

    const addOptions = (select, values) => {
      Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, 'zh-CN')).forEach(value => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
      });
    };
    addOptions(moduleSelect, Array.from(records.values(), item => item.module));
    addOptions(typeSelect, Array.from(records.values(), item => item.type));

    const sections = new Map();
    const caseHeadings = Array.from(article.querySelectorAll('h3')).filter(heading => /^TC-\d{3}/.test(heading.textContent.trim()));
    caseHeadings.forEach(heading => {
      const id = heading.textContent.trim().match(/^TC-\d{3}/)[0];
      const wrapper = document.createElement('section');
      wrapper.className = 'test-case-section';
      wrapper.dataset.testId = id;
      heading.parentNode.insertBefore(wrapper, heading);
      let node = heading;
      while (node && !(node !== heading && (node.tagName === 'H2' || node.tagName === 'H3'))) {
        const next = node.nextSibling;
        wrapper.appendChild(node);
        node = next;
      }
      sections.set(id, wrapper);
    });

    const empty = document.createElement('p');
    empty.className = 'test-empty';
    empty.hidden = true;
    empty.textContent = '没有符合当前筛选条件的测试用例。';
    const detailHeading = Array.from(article.querySelectorAll('h2')).find(heading => heading.textContent.includes('详细用例'));
    detailHeading?.insertAdjacentElement('afterend', empty);

    function applyFilters() {
      const keyword = search.value.trim().toLocaleLowerCase('zh-CN');
      let visible = 0;
      records.forEach(record => {
        const section = sections.get(record.id);
        const text = `${record.id} ${record.module} ${record.priority} ${record.type} ${record.scenario} ${record.status} ${section?.textContent || ''}`.toLocaleLowerCase('zh-CN');
        const matches = (!keyword || text.includes(keyword))
          && (!moduleSelect.value || record.module === moduleSelect.value)
          && (!prioritySelect.value || record.priority === prioritySelect.value)
          && (!typeSelect.value || record.type === typeSelect.value)
          && (!statusSelect.value || record.status === statusSelect.value);
        record.row.hidden = !matches;
        if (section) section.hidden = !matches;
        if (matches) visible += 1;
      });
      empty.hidden = visible !== 0;
      count.textContent = `${visible} / ${records.size} 条`;
    }

    [search, moduleSelect, prioritySelect, typeSelect, statusSelect].forEach(control => {
      control.addEventListener(control === search ? 'input' : 'change', applyFilters);
    });
    reset.addEventListener('click', () => {
      search.value = '';
      moduleSelect.value = '';
      prioritySelect.value = '';
      typeSelect.value = '';
      statusSelect.value = '';
      applyFilters();
      search.focus();
    });
    applyFilters();
  });
}());
