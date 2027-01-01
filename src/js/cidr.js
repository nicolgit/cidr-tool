var visibleColumns = {
    subnet: true,
    name: true,
    netmask: false,
    range: false,
    useable: true,
    hosts: true,
    divide: true,
    join: true,
  };
  
  var curNetwork = 0;
  var curMask = 0;
  
  function updateNetwork()
  {
    var newNetworkStr = document.forms['calc'].elements['network'].value;
    var newMask = parseInt(document.forms['calc'].elements['netbits'].value);
  
    var newNetwork = inet_aton(newNetworkStr);
  
    if (newNetwork === null) {
      alert('Invalid network address entered');
      return;
    }
  
    var tmpNetwork = network_address(newNetwork, newMask);
    if (newNetwork != tmpNetwork) {
      alert('The network address entered is not on a network boundary for this mask.\nIt has been changed to '+inet_ntoa(tmpNetwork)+'.');
      newNetwork = tmpNetwork;
      document.forms['calc'].elements['network'].value = inet_ntoa(tmpNetwork);
    }
  
    if (newMask < 0 || newMask > 29) {
      alert('The network mask you have entered is invalid');
      return;
    }
  
    if (curMask == 0) {
      curMask = newMask;
      curNetwork = newNetwork;
      startOver();
    }
    else if (curMask != newMask && confirm('You are changing the base network from /'+curMask+' to /'+newMask+'. This will reset any changes you have made. Proceed?')) {
      curMask = newMask;
      curNetwork = newNetwork;
  
      startOver();
    }
    else {
      document.forms['calc'].elements['netbits'].value = curMask;
      curNetwork = newNetwork;
  
      recreateTables();
    }
  }
  
  function startOver()
  {
    rootSubnet = [0, 0, null];
  
    recreateTables();
  }
  
  function recreateTables()
  {
    // Update header visibility
    for (const name in visibleColumns) {
      console.log(name)
      document.getElementById(name + 'Header').style.display = visibleColumns[name] ? 'table-cell' : 'none';
    }
  
    var calcbody = document.getElementById('calcbody');
    if (!calcbody) {
      alert('Body not found');
      return;
    }
  
    while (calcbody.hasChildNodes()) {
      calcbody.removeChild(calcbody.firstChild);
    }
  
    updateNumChildren(rootSubnet);
    updateDepthChildren(rootSubnet);
  
    createRow(calcbody, rootSubnet, curNetwork, curMask, [curMask, rootSubnet[1], rootSubnet], rootSubnet[0]);

    refreshReservedSubnetNameOptions();
  
    document.getElementById('joinHeader').colSpan = (rootSubnet[0] > 0 ? rootSubnet[0] : 1);
  //  document.getElementById('col_join').span = (rootSubnet[0] > 0 ? rootSubnet[0] : 1);
  
    updateSaveLink();
  }
  
  /* Create the bookmark hyperlink */
  function updateSaveLink()
  {
    var link = document.getElementById('saveLink');
    if (!link) {
      return;
    }
  
    link.href = 'index.html?'+buildStateQuery(curNetwork, curMask, rootSubnet, visibleColumns);
  }
  
  function openBicep()
  {
    window.location.href = 'bicep.html?'+buildStateQuery(curNetwork, curMask, rootSubnet, visibleColumns);
  }
  
  function openArm()
  {
    window.location.href = 'arm.html?'+buildStateQuery(curNetwork, curMask, rootSubnet, visibleColumns);
  }

  function openTerraform()
  {
    window.location.href = 'terraform.html?'+buildStateQuery(curNetwork, curMask, rootSubnet, visibleColumns);
  }

  function getExportTable()
  {
    var columnDefinitions = [
      { key: 'subnet', header: 'Subnet address' },
      { key: 'name', header: 'Subnet name' },
      { key: 'netmask', header: 'Netmask' },
      { key: 'range', header: 'Range of addresses' },
      { key: 'useable', header: 'Useable IPs' },
      { key: 'hosts', header: 'Hosts' }
    ];
    var columns = columnDefinitions.filter(function (column) {
      return visibleColumns[column.key];
    });
    var subnets = collectSubnets(rootSubnet, curNetwork, curMask, []);
    var rows = subnets.map(function (subnet) {
      var prefixParts = subnet.prefix.split('/');
      var address = inet_aton(prefixParts[0]);
      var mask = parseInt(prefixParts[1]);
      var lastAddress = subnet_last_address(address, mask);
      var values = {
        subnet: subnet.prefix,
        name: subnet.name,
        netmask: inet_ntoa(subnet_netmask(mask)),
        range: inet_ntoa(address)+' - '+inet_ntoa(lastAddress),
        useable: inet_ntoa(address+4)+' - '+inet_ntoa(lastAddress-1),
        hosts: (subnet_addresses(mask)-5)+' + 5 Azure reserved'
      };

      return columns.map(function (column) {
        return values[column.key];
      });
    });

    return {
      headers: columns.map(function (column) { return column.header; }),
      rows: rows
    };
  }

  function downloadGeneratedFile(content, type, fileName)
  {
    var blobUrl = URL.createObjectURL(new Blob([content], { type: type }));
    var link = document.createElement('A');

    link.href = blobUrl;
    link.download = fileName;
    link.click();

    URL.revokeObjectURL(blobUrl);
  }

  function escapeCsvValue(value)
  {
    var text = String(value);
    return /[",\r\n]/.test(text) ? '"'+text.replace(/"/g, '""')+'"' : text;
  }

  function generateCsv()
  {
    var table = getExportTable();
    if (table.headers.length === 0) {
      alert('Select at least one data column before generating a CSV file.');
      return;
    }

    var lines = [table.headers].concat(table.rows).map(function (row) {
      return row.map(escapeCsvValue).join(',');
    });

    downloadGeneratedFile('\ufeff'+lines.join('\r\n'), 'text/csv;charset=utf-8', 'subnets.csv');
  }

  function escapeMarkdownValue(value)
  {
    return String(value)
      .replace(/\\/g, '\\\\')
      .replace(/\|/g, '\\|')
      .replace(/\r?\n/g, '<br>');
  }

  function generateMarkdownTable()
  {
    var table = getExportTable();
    if (table.headers.length === 0) {
      alert('Select at least one data column before generating a Markdown table.');
      return;
    }

    var lines = [
      '| '+table.headers.map(escapeMarkdownValue).join(' | ')+' |',
      '| '+table.headers.map(function () { return '---'; }).join(' | ')+' |'
    ];

    table.rows.forEach(function (row) {
      lines.push('| '+row.map(escapeMarkdownValue).join(' | ')+' |');
    });

    downloadGeneratedFile(lines.join('\n')+'\n', 'text/markdown;charset=utf-8', 'subnets.md');
  }
  
  function createRow(calcbody, node, address, mask, labels, depth)
  {
    if (node[2]) {
      var newlabels = labels;
      newlabels.push(mask+1);
      newlabels.push(node[2][0][1]);
      newlabels.push(node[2][0]);
      createRow(calcbody, node[2][0], address, mask+1, newlabels, depth-1);
  
      newlabels = new Array();
      newlabels.push(mask+1);
      newlabels.push(node[2][1][1]);
      newlabels.push(node[2][1]);
      createRow(calcbody, node[2][1], address+subnet_addresses(mask+1), mask+1, newlabels, depth-1);
    }
    else {
      var newRow = document.createElement('TR');
      calcbody.appendChild(newRow);
  
      /* subnet address */
      if (visibleColumns.subnet) {
        var newCell = document.createElement('TD');
        newCell.appendChild(document.createTextNode(inet_ntoa(address)+'/'+mask));
        newRow.appendChild(newCell);
      }
  
      /* subnet name */
      if (visibleColumns.name) {
        var newCell = document.createElement('TD');
        var nameControl = createSubnetNameControl(node);
        newCell.appendChild(nameControl);
        newRow.appendChild(newCell);
      }
  
      var addressFirst = address;
      var addressLast = subnet_last_address(address, mask);
      var useableFirst = address + 4;
      var useableLast = addressLast - 1;
      var numHosts;
      var addressRange;
      var usaebleRange;
  
      if (mask == 32) {
        addressRange = inet_ntoa(addressFirst);
        useableRange = addressRange;
        numHosts = 1;
      }
      else {
        addressRange = inet_ntoa(addressFirst)+' - '+inet_ntoa(addressLast);
        if (mask == 31) {
      useableRange = addressRange;
      numHosts = 2;
        }
        else {
      useableRange = inet_ntoa(useableFirst)+' - '+inet_ntoa(useableLast);
      numHosts = (1 + useableLast - useableFirst);
        }
      }
  
      /* netmask */
      if (visibleColumns.netmask) {
        var newCell = document.createElement('TD');
        newCell.appendChild(document.createTextNode(inet_ntoa(subnet_netmask(mask))));
        newRow.appendChild(newCell);
      }
  
      /* range of addresses */
      if (visibleColumns.range) {
        var newCell = document.createElement('TD');
        newCell.appendChild(document.createTextNode(addressRange));
        newRow.appendChild(newCell);
      }
  
      /* useable addresses */
      if (visibleColumns.useable) {
        var newCell = document.createElement('TD');
        newCell.appendChild(document.createTextNode(useableRange));
        newRow.appendChild(newCell);
      }
  
      /* Hosts */
      if (visibleColumns.hosts) {
        var newCell = document.createElement('TD');
        newCell.appendChild(document.createTextNode(numHosts + " + 5 Azure reserved"));
        newRow.appendChild(newCell);
      }
  
      /* actions */
  
      if (visibleColumns.divide) {
        var newCell = document.createElement('TD');
        newRow.appendChild(newCell);
  
        if (mask == 29) {
      var newLink = document.createElement('SPAN');
      newLink.className = 'disabledAction';
      newLink.appendChild(document.createTextNode('Divide'));
      newCell.appendChild(newLink);
        }
        else {
      var newLink = document.createElement('A');
      newLink.href = '#';
      newLink.onclick = function () { divide(node); return false; }
      newLink.appendChild(document.createTextNode('Divide'));
      newCell.appendChild(newLink);
        }
      }
  
      if (visibleColumns.join) {
        var colspan = depth - node[0];
  
        for (var i=(labels.length/3)-1; i>=0; i--) {
      var mask = labels[i*3];
      var rowspan = labels[(i*3)+1];
      var joinnode = labels[(i*3)+2];
  
      var newCell = document.createElement('TD');
      newCell.rowSpan = (rowspan > 1 ? rowspan : 1);
      newCell.colSpan = (colspan > 1 ? colspan : 1);
  
      if (i == (labels.length/3)-1) {
        newCell.className = 'maskSpan';
      }
      else {
        newCell.className = 'maskSpanJoinable';
        newCell.onclick = newJoin(joinnode);
        //	newCell.onmouseover = function() { window.status = joinnode[0]+'---'+joinnode[1]+'---'+joinnode[2]+'>>>>>'+node[2];}
      }
  
    var maskText = document.createElement('P');
    maskText.innerText = '/' + mask;
    newCell.appendChild(maskText);
    newRow.appendChild(newCell);
  
      colspan = 1; // reset for subsequent cells
        }
      }
    }
  
  }
  
  /* This is necessary because 'joinnode' changes during the scope of the caller */
  function newJoin(joinnode)
  {
    return function() { join(joinnode) };
  }

  var reservedSubnetNames = [
    { name: 'GatewaySubnet', maxPrefix: 27 },
    { name: 'AzureFirewallSubnet', maxPrefix: 26 },
    { name: 'AzureFirewallManagementSubnet', maxPrefix: 26 },
    { name: 'AzureBastionSubnet', maxPrefix: 26 },
    { name: 'RouteServerSubnet', maxPrefix: 26 }
  ];

  function createSubnetNameWarning()
  {
    var warning = document.createElement('SPAN');
    warning.className = 'subnet-name-warning';
    warning.textContent = '\u26a0\ufe0f';
    warning.hidden = true;
    warning.tabIndex = 0;
    warning.setAttribute('role', 'img');
    return warning;
  }

  function updateSubnetNameWarning(warning, message)
  {
    warning.hidden = !message;
    warning.title = message;
    warning.setAttribute('aria-label', message);
  }

  function createSubnetNameControl(node)
  {
    var wrapper = document.createElement('DIV');
    wrapper.className = 'subnet-name-wrapper';

    var nameInput = document.createElement('INPUT');
    nameInput.type = 'text';
    nameInput.size = 30;
    nameInput.maxLength = 80;
    nameInput.value = node[3] ? node[3] : '';

    var menu = document.createElement('DIV');
    menu.className = 'subnet-name-menu';
    menu.hidden = true;
    nameInput.oninput = newNameHandler(node, menu);

    reservedSubnetNames.forEach(function (reserved) {
      var option = document.createElement('BUTTON');
      option.type = 'button';
      option.className = 'subnet-name-option';
      option.textContent = reserved.name+'\n(min. /'+reserved.maxPrefix+')';
      option.dataset.subnetName = reserved.name;
      option.onmousedown = function (event) { event.preventDefault(); };
      option.onclick = function () {
        nameInput.value = reserved.name;
        node[3] = reserved.name;
        updateSaveLink();
        refreshReservedSubnetNameOptions();
        menu.hidden = true;
        nameInput.focus();
      };
      menu.appendChild(option);
    });

    nameInput.onfocus = function () {
      refreshReservedSubnetNameOptions();
      menu.hidden = !menu.querySelector('.subnet-name-option:not([hidden])');
    };
    nameInput.onblur = function () {
      window.setTimeout(function () { menu.hidden = true; }, 150);
    };
    nameInput.onkeydown = function (event) {
      if (event.key === 'Escape') {
        menu.hidden = true;
      }
    };

    wrapper.appendChild(nameInput);
    wrapper.sizeWarning = createSubnetNameWarning();
    wrapper.duplicateWarning = createSubnetNameWarning();
    wrapper.missingWarning = createSubnetNameWarning();
    wrapper.appendChild(wrapper.sizeWarning);
    wrapper.appendChild(wrapper.duplicateWarning);
    wrapper.appendChild(wrapper.missingWarning);
    wrapper.appendChild(menu);
    wrapper.dataset.subnetNameNode = 'active';
    wrapper.subnetNameNode = node;
    wrapper.nameInput = nameInput;
    wrapper.refreshSubnetNameOptions = function (usedNames) {
      Array.prototype.forEach.call(menu.querySelectorAll('.subnet-name-option'), function (option) {
        var name = option.dataset.subnetName.toLowerCase();
        var useCount = usedNames[name] || 0;
        var currentName = node[3] ? node[3].trim().toLowerCase() : '';
        option.disabled = useCount > 1 || (useCount === 1 && currentName !== name);
        option.hidden = !name.startsWith(nameInput.value.toLowerCase());
      });
    };

    return wrapper;
  }

  function refreshReservedSubnetNameOptions()
  {
    var controls = document.querySelectorAll('.subnet-name-wrapper');
    var subnets = collectSubnets(rootSubnet, curNetwork, curMask, []);
    var usedNames = Object.create(null);

    subnets.forEach(function (subnet) {
      var name = subnet.name.trim().toLowerCase();
      if (name) {
        usedNames[name] = (usedNames[name] || 0) + 1;
      }
    });

    Array.prototype.forEach.call(controls, function (control, index) {
      control.refreshSubnetNameOptions(usedNames);
      var subnet = subnets[index];
      var name = subnet.name.trim().toLowerCase();
      var missing = !name;
      var duplicate = name && usedNames[name] > 1;
      var reserved = reservedSubnetNames.find(function (candidate) {
        return candidate.name.toLowerCase() === name;
      });
      var prefix = parseInt(subnet.prefix.split('/')[1], 10);
      var tooSmall = reserved && prefix > reserved.maxPrefix;

      control.nameInput.classList.toggle('subnet-name-input-duplicate', !!duplicate);
      control.nameInput.classList.toggle('subnet-name-input-size-invalid', !!tooSmall);
      control.nameInput.classList.toggle('subnet-name-input-missing', missing);
      if (duplicate || tooSmall || missing) {
        control.nameInput.setAttribute('aria-invalid', 'true');
      }
      else {
        control.nameInput.removeAttribute('aria-invalid');
      }
      updateSubnetNameWarning(control.sizeWarning, tooSmall
        ? reserved.name+' requires a /'+reserved.maxPrefix+' or larger subnet; the current subnet is /'+prefix+'.'
        : '');
      updateSubnetNameWarning(control.duplicateWarning, duplicate
        ? 'Duplicate subnet name: '+subnet.name.trim()+'. Subnet names must be unique within this network.'
        : '');
      updateSubnetNameWarning(control.missingWarning, missing
        ? 'Subnet name is missing.'
        : '');
    });
  }
  
  /* Same reason: keep a stable reference to the edited node */
  function newNameHandler(namenode, menu)
  {
    return function () {
      namenode[3] = this.value;
      updateSaveLink();
      refreshReservedSubnetNameOptions();
      menu.hidden = !menu.querySelector('.subnet-name-option:not([hidden])');
    };
  }
  
  function divide(node)
  {
    node[2] = new Array();
    node[2][0] = [0, 0, null];
    node[2][1] = [0, 0, null];
    recreateTables();
  }
  
  function join(node)
  {
    /* easy as pie */
    node[2] = null;
    recreateTables();
  }
  
  function updateNumChildren(node)
  {
    if (node[2] == null) {
      node[1] = 0;
      return 1;
    }
    else {
      node[1] = updateNumChildren(node[2][0]) + updateNumChildren(node[2][1]);
      return node[1];
    }
  }
  
  function updateDepthChildren(node)
  {
    if (node[2] == null) {
      node[0] = 0;
      return 1;
    }
    else {
      node[0] = updateDepthChildren(node[2][0]) + updateDepthChildren(node[2][1]);
      return node[1];
    }
  }
  
  
  var rootSubnet;
  
  // each node is Array:
  // [0] => depth of children, total number of visible children, children, subnet name

  function loadColumnPreferences()
  {
    var stored;
    try {
      stored = window.localStorage.getItem('cidr-tool.visibleColumns');
    }
    catch (error) {
      console.warn('Unable to read column preferences:', error);
      return;
    }

    if (stored === null) {
      return;
    }

    var preferences;
    try {
      preferences = JSON.parse(stored);
    }
    catch (error) {
      console.warn('Invalid column preferences:', error);
      return;
    }

    if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
      console.warn('Invalid column preferences: expected an object');
      return;
    }

    for (const col in visibleColumns) {
      if (Object.prototype.hasOwnProperty.call(preferences, col)) {
        if (typeof preferences[col] === 'boolean') {
          visibleColumns[col] = preferences[col];
        }
        else {
          console.warn('Invalid column preference for '+col);
        }
      }
    }
  }

  function saveColumnPreferences()
  {
    try {
      window.localStorage.setItem('cidr-tool.visibleColumns', JSON.stringify(visibleColumns));
    }
    catch (error) {
      console.warn('Unable to save column preferences:', error);
    }
  }
  
  function calcOnLoad()
  {
    var state = parseState();

    loadColumnPreferences();
    if (state !== null && state.columns !== null) {
      for (const col in visibleColumns) {
        visibleColumns[col] = (state.columns.indexOf(col) >= 0);
      }
      saveColumnPreferences();
    }

    for (const col in visibleColumns) {
      var cb = document.getElementById('cb_'+col);
      if (cb) {
        cb.checked = visibleColumns[col];
      }
    }

    if (state === null) {
      updateNetwork();
      return;
    }

    document.forms['calc'].elements['network'].value = inet_ntoa(state.network);
    document.forms['calc'].elements['netbits'].value = state.mask;
    updateNetwork();
  
    rootSubnet = state.root;
    recreateTables();
  }
  
  window.onload = calcOnLoad;
  
  function toggleColumn(cb)
  {
    var colName = 'col_'+(cb.id.substr(3));
  //  var col = document.getElementById(colName);
  
    visibleColumns[cb.id.substr(3)] = cb.checked;
    saveColumnPreferences();
  
  //  if (cb.checked) {
  //    col.style.display = 'table-column';
  //    col.style.visibility = 'visible';
  //  }
  //  else {
  //    col.style.display = 'none';
  //    col.style.visibility = 'collapse';
  //  }
    recreateTables(); /* because IE draws lines all over the place with border-collapse */
  }
  
  //-->