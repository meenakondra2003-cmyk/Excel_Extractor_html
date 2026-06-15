document.addEventListener('DOMContentLoaded', () => {
  const resetButton = document.getElementById('reset_button');
  const processingStatus = document.getElementById('processing-status');
  const uploadForm = document.getElementById('upload-form');

  // DOM Elements for dynamic results
  const statusMessage = document.getElementById('status-message');
  const uploadedFileInfo = document.getElementById('uploaded-file-info');
  const uploadedNameSpan = document.getElementById('uploaded-name-span');
  const downloadLinksInfo = document.getElementById('download-links-info');
  const downloadCountSpan = document.getElementById('download-count-span');
  const downloadLinksList = document.getElementById('download-links-list');
  const errorsInfo = document.getElementById('errors-info');
  const errorsList = document.getElementById('errors-list');

  let activeBlobUrls = [];

  function clearActiveBlobUrls() {
    activeBlobUrls.forEach(url => URL.revokeObjectURL(url));
    activeBlobUrls = [];
  }

  // Reset button logic
  if (resetButton) {
    resetButton.addEventListener('click', () => {
      uploadForm.reset();
      clearActiveBlobUrls();

      // Hide all dynamic results and feedback messages
      statusMessage.style.display = 'none';
      statusMessage.textContent = '';

      uploadedFileInfo.style.display = 'none';
      uploadedNameSpan.textContent = '';

      downloadLinksInfo.style.display = 'none';
      downloadLinksList.innerHTML = '';
      downloadCountSpan.textContent = '0';

      errorsInfo.style.display = 'none';
      errorsList.innerHTML = '';

      processingStatus.style.display = 'none';
    });
  }

  // Main logic
  const EXCLUDE_HEADERS = new Set([
    'product name',
    'product description',
    'product id / style id',
    'sku id',
    'group id',
    'ean/upc',
    'net quantity',
    'net quantity (n)',
    'net weight (gms)',
    'inventory',
    'country of origin',
    'meesho price',
    'wrong/defective returns price',
    'mrp',
    'manufacturer name',
    'manufacturer address',
    'manufacturer pincode',
    'packer name',
    'packer address',
    'packer pincode',
    'importer name',
    'importer address',
    'importer pincode',
    'image 1 (front)',
    'image 2',
    'image 3',
    'image 4',
    'field type (compulsory, recommended, system_use) ->',
    'field names',
    'v2',
    'validation',
    'reason',
    'occasion',
    'chest size',
    'length size',
    'shoulder size'
  ]);

  const EXCLUDE_KEYWORDS = [
    'error', 'status', 'message', 'price', 'inventory', 'manufacturer',
    'packer', 'importer', 'image', 'sku', 'id', 'ean', 'upc', 'group',
    'pincode', 'address', 'returns', 'validation', 'reason', 'barcode',
    'mrp', 'meesho', 'net quantity', 'net weight', 'weight (gms)', 'shipping',
    'logistics', 'tax', 'commission', 'margin', 'account', 'system',
    'internal', 'audit', 'template', 'note', 'vendor', 'supplier', 'batch',
    'instructions', 'description', 'field type', 'field names', 'url', 'link',
    'product id', 'style id', 'group id', 'product description'
  ];

  const INCLUDE_KEYWORDS = [
    'color', 'fabric', 'material', 'fit', 'shape', 'neck', 'occasion', 'pattern',
    'print', 'sleeve', 'length', 'size', 'brand', 'character', 'hemline', 'pocket',
    'style', 'gender', 'type', 'variation', 'variant', 'product type', 'feature',
    'model', 'flavor', 'fragrance', 'ingredient', 'benefit', 'battery', 'ram',
    'storage', 'processor', 'display', 'resolution', 'assembly', 'finish',
    'volume', 'height', 'width', 'depth', 'diameter', 'weight'
  ];

  function normalizeText(text) {
    if (text === null || text === undefined) {
      return '';
    }
    let normalized = String(text).trim().toLowerCase();
    normalized = normalized.replace(/[^a-z0-9]+/g, ' ');
    return normalized.trim().split(/\s+/).filter(Boolean).join(' ');
  }

  function headerIsExcluded(header) {
    const normalized = normalizeText(header);
    if (EXCLUDE_HEADERS.has(normalized)) {
      return true;
    }
    return EXCLUDE_KEYWORDS.some(keyword => normalized.includes(keyword));
  }

  function headerIsIncluded(header) {
    const normalized = normalizeText(header);
    if (INCLUDE_KEYWORDS.some(keyword => keyword === normalized)) {
      return true;
    }
    return INCLUDE_KEYWORDS.some(keyword => normalized.includes(keyword));
  }

  function isSizeValue(value) {
    if (value === null || value === undefined) {
      return false;
    }
    const text = normalizeText(value);
    if (!text) {
      return false;
    }

    const exactSizes = new Set([
      's', 'm', 'l', 'xl', 'xxl', 'xxxl', 'xs', 'xxs',
      'free size', 'free-size', 'one size', 'one-size', 'os'
    ]);
    if (exactSizes.has(text)) {
      return true;
    }

    if (/^\d{1,3}$/.test(text)) {
      return true;
    }

    if (/^\d{1,3}\s*[-/]\s*\d{1,3}$/.test(text)) {
      return true;
    }

    if (text.includes('size')) {
      const terms = ['free', 'one', 'small', 'medium', 'large', 'xl', 'xxl', 'xs', 's', 'm', 'l'];
      if (terms.some(term => text.includes(term))) {
        return true;
      }
    }

    return false;
  }

  function valuesLookLikeSize(values) {
    const nonEmpty = values.filter(v => v !== null && v !== undefined && String(v).trim() !== "");
    if (nonEmpty.length === 0) {
      return false;
    }

    let sizeCount = 0;
    for (const v of nonEmpty) {
      if (isSizeValue(v)) {
        sizeCount++;
      }
    }

    if (sizeCount === 0) {
      return false;
    }
    return sizeCount >= 3 || (sizeCount / nonEmpty.length) >= 0.4;
  }

  function valuesLookLikeCustomerSpec(values) {
    const nonEmpty = values.filter(v => v !== null && v !== undefined && String(v).trim() !== "");
    if (nonEmpty.length === 0) {
      return false;
    }

    const distinctValues = new Set(nonEmpty.map(v => String(v).trim().toLowerCase()));
    const stringValues = nonEmpty.filter(v => typeof v === 'string');
    const numericValues = nonEmpty.filter(v => typeof v === 'number');

    if (distinctValues.size < 2) {
      return false;
    }

    const stringRatio = stringValues.length / nonEmpty.length;
    const numericRatio = numericValues.length / nonEmpty.length;

    if (stringRatio >= 0.5 && distinctValues.size >= 5) {
      return true;
    }

    if (numericRatio >= 0.6 && distinctValues.size >= 3) {
      return true;
    }

    return false;
  }

  function isCustomerFacingSpec(header, sampleValues) {
    const normalized = normalizeText(header);
    if (headerIsExcluded(header)) {
      return false;
    }
    if (headerIsIncluded(header)) {
      return true;
    }

    if (normalized.includes('name') && normalized !== 'brand name') {
      return false;
    }
    if (normalized.includes('description')) {
      return false;
    }

    const genericTerms = [
      'country', 'manufacturer', 'packer', 'importer', 'sku', 'id',
      'ean', 'upc', 'group', 'inventory', 'price', 'returns',
      'validation', 'status', 'message'
    ];
    if (genericTerms.some(term => normalized.includes(term))) {
      return false;
    }

    const physicalTerms = ['length', 'width', 'height', 'depth', 'diameter', 'weight'];
    if (physicalTerms.some(term => normalized.includes(term))) {
      return true;
    }

    return valuesLookLikeCustomerSpec(sampleValues);
  }

  function findValidationSheet(workbook) {
    for (const name of workbook.SheetNames) {
      const normalized = normalizeText(name);
      if (normalized === 'validation' || normalized === 'validation sheet') {
        return workbook.Sheets[name];
      }
    }
    throw new Error('Validation sheet not found. Expected sheet named "Validation" or "Validation Sheet".');
  }

  function getSelectedColumns(sheet) {
    // sheet_to_json(sheet, {header: 1}) returns a 2D array representation of the sheet
    const rows = XLSX.utils.sheet_to_json(sheet, {header: 1, defval: null});
    const headerRow = rows[0] || [];
    const maxRow = rows.length;
    const sampleRowCount = Math.min(maxRow, 40);
    const sampleRows = rows.slice(2, sampleRowCount); // slice from row 3 index 2 to index sampleRowCount

    const selectedColumns = [];
    // Skip index 1 (the first column)
    for (let index = 1; index < headerRow.length; index++) {
      const header = headerRow[index];
      if (header === null || header === undefined || String(header).trim() === '') {
        continue;
      }

      // Collect sample values for this column
      const sampleValues = sampleRows.map(row => (row && index < row.length) ? row[index] : null);

      if (isCustomerFacingSpec(header, sampleValues)) {
        let outputHeader = header;
        if (normalizeText(header) === 'variation' && valuesLookLikeSize(sampleValues)) {
          outputHeader = 'Size';
        }
        // index + 1 is the 1-based index matching Python logic
        selectedColumns.push({
          index: index + 1,
          originalHeader: header,
          outputHeader: outputHeader
        });
      }
    }
    return selectedColumns;
  }

  function copySelectedColumns(sheet, selectedColumns) {
    const rows = XLSX.utils.sheet_to_json(sheet, {header: 1, defval: null});
    const newRows = [];

    // Header Row
    newRows.push(selectedColumns.map(col => col.outputHeader));

    // Data rows (from row 3 onwards, index 2)
    const dataRows = rows.slice(2);
    for (const row of dataRows) {
      const outputRow = selectedColumns.map(col => (row && col.index - 1 < row.length) ? row[col.index - 1] : null);
      newRows.push(outputRow);
    }

    const newWorkbook = XLSX.utils.book_new();
    const newSheet = XLSX.utils.aoa_to_sheet(newRows);
    XLSX.utils.book_append_sheet(newWorkbook, newSheet, 'Product Specifications');
    
    // Write out workbook
    const outBinary = XLSX.write(newWorkbook, {bookType: 'xlsx', type: 'array'});
    return outBinary;
  }

  function secureFilename(name) {
    let filename = name.replace(/\s+/g, '_');
    filename = filename.replace(/[^a-zA-Z0-9._-]/g, '');
    filename = filename.replace(/^[.-]+/, '');
    if (!filename) {
      filename = 'file.xlsx';
    }
    return filename;
  }

  function getStem(filename) {
    const lastDot = filename.lastIndexOf('.');
    if (lastDot === -1) return filename;
    return filename.substring(0, lastDot);
  }

  function getExtension(filename) {
    const lastDot = filename.lastIndexOf('.');
    if (lastDot === -1) return '';
    return filename.substring(lastDot + 1).toLowerCase();
  }

  function readFileAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = (e) => reject(new Error("File reading failed."));
      reader.readAsArrayBuffer(file);
    });
  }

  if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      // Clear previous outputs
      clearActiveBlobUrls();
      statusMessage.style.display = 'none';
      statusMessage.textContent = '';
      uploadedFileInfo.style.display = 'none';
      uploadedNameSpan.textContent = '';
      downloadLinksInfo.style.display = 'none';
      downloadLinksList.innerHTML = '';
      downloadCountSpan.textContent = '0';
      errorsInfo.style.display = 'none';
      errorsList.innerHTML = '';

      // Show processing status
      processingStatus.style.display = 'block';
      processingStatus.textContent = 'Processing your upload, please wait...';

      const fileInput = document.getElementById('input_file');
      const file = fileInput.files[0];
      if (!file) {
        statusMessage.textContent = "No file selected.";
        statusMessage.style.display = 'block';
        processingStatus.style.display = 'none';
        return;
      }

      const ext = getExtension(file.name);
      const SUPPORTED_EXCEL_EXTENSIONS = ['xlsx', 'xls', 'xlsm', 'xltx', 'xltm', 'xlsb'];
      const downloadLinks = [];
      const errors = [];

      if (SUPPORTED_EXCEL_EXTENSIONS.includes(ext)) {
        try {
          const data = await readFileAsArrayBuffer(file);
          const workbook = XLSX.read(data, {type: 'array', cellDates: true, cellNF: false, cellText: false});
          const sheet = findValidationSheet(workbook);
          const selectedColumns = getSelectedColumns(sheet);

          if (selectedColumns.length === 0) {
            throw new Error('No customer-facing specification columns were identified in the Validation sheet.');
          }

          const processedData = copySelectedColumns(sheet, selectedColumns);

          let outputName = document.getElementById('output_name').value.trim();
          if (!outputName) outputName = 'Product_Specifications.xlsx';
          if (!outputName.toLowerCase().endsWith('.xlsx')) {
            outputName += '.xlsx';
          }
          const safeOutputName = secureFilename(outputName);

          const blob = new Blob([processedData], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
          const url = URL.createObjectURL(blob);
          activeBlobUrls.push(url);

          downloadLinks.push({
            name: safeOutputName,
            url: url
          });

        } catch (err) {
          errors.push(err.message || 'Extraction failed.');
        }
      } else if (ext === 'zip') {
        try {
          const data = await readFileAsArrayBuffer(file);
          const zip = await JSZip.loadAsync(data);

          const members = [];
          zip.forEach((relativePath, zipEntry) => {
            if (zipEntry.dir) return;
            const name = zipEntry.name.split('/').pop();
            const memberExt = getExtension(name);
            const isMac = name.startsWith('._') || relativePath.includes('__MACOSX');
            if (SUPPORTED_EXCEL_EXTENSIONS.includes(memberExt) && !isMac) {
              members.push(zipEntry);
            }
          });

          if (members.length === 0) {
            throw new Error("No Excel files (.xlsx, .xls, .xlsm, .xltx, .xltm, .xlsb) were found inside the ZIP archive.");
          }

          const existingOutputNames = new Set();
          const generatedOutputs = [];

          for (const member of members) {
            const originalName = member.name.split('/').pop();
            if (!originalName) continue;

            let safeMemberName = secureFilename(originalName);
            const memberExt = getExtension(safeMemberName);
            if (!SUPPORTED_EXCEL_EXTENSIONS.includes(memberExt)) {
              safeMemberName += '.xlsx';
            }

            const stem = getStem(safeMemberName);
            let outputFileName = `${stem}_Product_Specifications.xlsx`;
            if (existingOutputNames.has(outputFileName)) {
              let duplicateIndex = 1;
              while (existingOutputNames.has(`${stem}_Product_Specifications_${duplicateIndex}.xlsx`)) {
                duplicateIndex++;
              }
              outputFileName = `${stem}_Product_Specifications_${duplicateIndex}.xlsx`;
            }
            existingOutputNames.add(outputFileName);

            try {
              const memberData = await member.async('arraybuffer');
              const workbook = XLSX.read(memberData, {type: 'array', cellDates: true, cellNF: false, cellText: false});
              const sheet = findValidationSheet(workbook);
              const selectedColumns = getSelectedColumns(sheet);

              if (selectedColumns.length === 0) {
                errors.push(`Extraction failed for ${safeMemberName}. Error: No customer-facing specification columns were identified in the Validation sheet.`);
                continue;
              }

              const processedData = copySelectedColumns(sheet, selectedColumns);
              generatedOutputs.push({
                name: outputFileName,
                data: processedData
              });
            } catch (exc) {
              errors.push(`Extraction failed for ${safeMemberName}. Error: ${exc.message || 'Unknown error'}`);
            }
          }

          if (generatedOutputs.length > 0) {
            const outZip = new JSZip();
            for (const gen of generatedOutputs) {
              outZip.file(gen.name, gen.data);
            }
            const zipBlob = await outZip.generateAsync({type: 'blob'});

            const stem = getStem(file.name);
            const zipName = `${stem}_Processed_Outputs.zip`;
            const url = URL.createObjectURL(zipBlob);
            activeBlobUrls.push(url);

            downloadLinks.push({
              name: zipName,
              url: url
            });
          }
        } catch (err) {
          errors.push(err.message || 'ZIP processing failed.');
        }
      } else {
        errors.push('Only Excel files and ZIP archives are supported.');
      }

      // Display Final Results and trigger downloads
      let finalMessage = null;
      if (downloadLinks.length === 0 && errors.length > 0) {
        finalMessage = "Extraction failed for all files.";
      } else if (errors.length > 0) {
        finalMessage = "Extraction completed with some errors.";
      }

      if (finalMessage) {
        statusMessage.textContent = finalMessage;
        statusMessage.style.display = 'block';
      }

      uploadedNameSpan.textContent = file.name;
      uploadedFileInfo.style.display = 'block';

      if (downloadLinks.length > 0) {
        downloadCountSpan.textContent = downloadLinks.length;
        downloadLinksList.innerHTML = '';
        downloadLinks.forEach(item => {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = item.url;
          a.download = item.name;
          a.textContent = item.name;
          li.appendChild(a);
          downloadLinksList.appendChild(li);

          // Auto trigger download
          a.click();
        });
        downloadLinksInfo.style.display = 'block';
      }

      if (errors.length > 0) {
        errorsList.innerHTML = '';
        errors.forEach(err => {
          const li = document.createElement('li');
          li.textContent = err;
          errorsList.appendChild(li);
        });
        errorsInfo.style.display = 'block';
      }

      processingStatus.style.display = 'none';
    });
  }
});
