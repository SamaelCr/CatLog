// --- ESTADO GLOBAL ---
let fileHandles = [];
let folderHandle = null;
let ignoreFilter = new GitIgnore("");
let presets = JSON.parse(localStorage.getItem('source_prompt_presets') || '{}');

// --- MODO CLARO / OSCURO INTEGRADO ---
const darkModeBtn = document.getElementById('darkModeToggle');
const htmlEl = document.documentElement;
const themeIcon = document.getElementById('themeIcon');

function applyTheme(isDark) {
    if (isDark) {
        htmlEl.classList.add('dark');
        themeIcon.className = 'fas fa-sun text-yellow-400';
    } else {
        htmlEl.classList.remove('dark');
        themeIcon.className = 'fas fa-moon text-indigo-500';
    }
}

if (localStorage.getItem('theme') === 'light') {
    applyTheme(false);
} else {
    applyTheme(true);
}

darkModeBtn.addEventListener('click', () => {
    const isDark = !htmlEl.classList.contains('dark');
    applyTheme(isDark);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
});

// --- INICIALIZACIÓN ---
document.addEventListener('DOMContentLoaded', () => {
    updatePresetSelect();
    tippy('[data-tippy-content]');
});

// --- ENLACE BOTÓN UNIVERSAL ---
// Hacemos que el botón active el input oculto
document.getElementById('uniBtn').addEventListener('click', () => {
    document.getElementById('universalFolder').click();
});

// --- CARGA DE ARCHIVOS (CHROME) ---
document.getElementById('folderBtn').addEventListener('click', async () => {
    try {
        folderHandle = await window.showDirectoryPicker();
        document.getElementById('selectedPath').textContent = `📁 Proyecto: ${folderHandle.name}`;
        document.getElementById('selectedPath').classList.remove('hidden');
        await startScan(folderHandle, false);
    } catch (err) {
        console.error("Cancelado o error:", err);
    }
});

// --- CARGA DE ARCHIVOS (UNIVERSAL / FIREFOX) ---
document.getElementById('universalFolder').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    document.getElementById('selectedPath').textContent = `📁 Proyecto: ${files[0].webkitRelativePath.split('/')[0]}`;
    document.getElementById('selectedPath').classList.remove('hidden');
    await startScan(files, true);
});

async function startScan(source, isUniversal) {
    fileHandles = [];
    document.getElementById('fileTree').innerHTML = '';
    showLoading(true, "Mapeando proyecto...");

    if (!isUniversal) {
        try {
            const gitFile = await source.getFileHandle('.gitignore');
            ignoreFilter = new GitIgnore(await (await gitFile.getFile()).text());
        } catch { ignoreFilter = new GitIgnore(""); }
        await recursiveScan(source, "");
    } else {
        const gitFile = source.find(f => f.name === ".gitignore");
        ignoreFilter = new GitIgnore(gitFile ? await gitFile.text() : "");

        for (const f of source) {
            if (!ignoreFilter.ignores(f.webkitRelativePath) && isTextFile(f.name)) {
                fileHandles.push({ path: f.webkitRelativePath, file: f, size: f.size });
            }
        }
    }

    renderTree();
    showLoading(false);
    updateTally();
}

async function recursiveScan(handle, path) {
    for await (const entry of handle.values()) {
        const fullPath = path ? `${path}/${entry.name}` : entry.name;
        if (ignoreFilter.ignores(fullPath)) continue;

        if (entry.kind === 'directory') {
            await recursiveScan(entry, fullPath);
        } else if (isTextFile(entry.name)) {
            const file = await entry.getFile();
            fileHandles.push({ path: fullPath, file: file, size: file.size });
        }
    }
}

function isTextFile(name) {
    const exts = [
        // Frontend / Web / JS
        'js', 'jsx', 'ts', 'tsx', 'vue', 'svelte', 'astro', 'html', 'htm', 'css', 'scss', 'sass', 'less',
        // Backend / Mobile / General
        'rs', 'go', 'py', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'php', 'rb', 'swift', 'kt', 'kts', 'dart', 'scala', 'groovy', 'lua', 'r', 'jl', 'm',
        // Config / Data / Markup
        'json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'ini', 'env', 'xml', 'csv', 'md', 'mdx', 'txt', 'graphql', 'gql', 'lock', 'gradle', 'properties',
        // Scripting / DevOps
        'sh', 'bash', 'zsh', 'bat', 'cmd', 'ps1', 'tf', 'tfvars', 'mk',
        // Otros
        'prisma', 'sql', 'sol', 'ex', 'exs', 'erl', 'clj'
    ];

    const lowerName = name.toLowerCase();
    return exts.includes(lowerName.split('.').pop()) ||
        ['dockerfile', 'makefile', 'cmakelists.txt', 'gemfile', 'podfile'].includes(lowerName);
}

// --- RENDERIZADO DEL ÁRBOL JERÁRQUICO EN HTML ---
function renderTree() {
    const treeEl = document.getElementById('fileTree');
    treeEl.innerHTML = '';

    const root = {};
    fileHandles.forEach(fh => {
        const parts = fh.path.split('/');
        let current = root;
        parts.forEach((part, i) => {
            if (i === parts.length - 1) {
                current[part] = { __isFile: true, data: fh };
            } else {
                if (!current[part]) current[part] = {};
                current = current[part];
            }
        });
    });

    function walk(obj, parentEl, currentPath = "", depth = 0) {
        const keys = Object.keys(obj).sort((a, b) => {
            const aIsFile = !!obj[a].__isFile;
            const bIsFile = !!obj[b].__isFile;
            if (!aIsFile && bIsFile) return -1;
            if (aIsFile && !bIsFile) return 1;
            return a.localeCompare(b);
        });

        keys.forEach((key, index) => {
            const isLast = index === keys.length - 1;
            const nodeObj = obj[key];
            const fullPath = currentPath ? `${currentPath}/${key}` : key;
            const isFile = nodeObj.__isFile;

            const div = document.createElement('div');
            div.className = `tree-node ${depth > 0 ? 'tree-line' : ''} ${isLast && depth > 0 ? 'tree-last' : ''} ${depth > 0 ? 'tree-indent' : ''} py-1`;

            if (isFile) {
                const fh = nodeObj.data;
                div.innerHTML = `
                    <div class="flex items-center gap-2 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded px-2 py-0.5 transition-colors cursor-pointer file-row">
                        <input type="checkbox" checked data-path="${fh.path}" data-type="file" class="file-cb accent-purple-600 dark:accent-solanapurple w-4 h-4 cursor-pointer">
                        <i class="far fa-file-code text-gray-500 dark:text-zinc-500"></i>
                        <span class="text-sm text-gray-800 dark:text-zinc-300 truncate font-medium">${key}</span>
                        <span class="ml-auto text-[10px] text-gray-500 dark:text-zinc-600 font-mono">${(fh.size / 1024).toFixed(1)} KB</span>
                    </div>
                `;
                parentEl.appendChild(div);
            } else {
                div.innerHTML = `
                    <div class="flex items-center gap-2 hover:bg-gray-200 dark:hover:bg-zinc-800 rounded px-2 py-0.5 transition-colors cursor-pointer folder-row">
                        <i class="fas fa-chevron-down text-[10px] text-gray-500 dark:text-zinc-500 transition-transform duration-200 fold-icon w-4 text-center"></i>
                        <input type="checkbox" checked data-path="${fullPath}" data-type="directory" class="accent-blue-600 dark:accent-blue-500 w-4 h-4 cursor-pointer">
                        <i class="fas fa-folder text-blue-600 dark:text-blue-500"></i>
                        <span class="text-sm font-bold text-gray-900 dark:text-white truncate select-none">${key}</span>
                    </div>
                    <div class="folder-content transition-all duration-200"></div>
                `;
                parentEl.appendChild(div);
                walk(nodeObj, div.querySelector('.folder-content'), fullPath, depth + 1);
            }
        });
    }

    walk(root, treeEl);
}

// --- LÓGICA DE CHECKBOXES (CARPETAS Y ARCHIVOS) ---
document.getElementById('fileTree').addEventListener('change', (e) => {
    const target = e.target;

    if (target.dataset.type === 'directory') {
        const folderPath = target.dataset.path;
        const isChecked = target.checked;
        const checkboxes = document.querySelectorAll(`.file-cb[data-path^="${folderPath}/"]`);
        checkboxes.forEach(cb => cb.checked = isChecked);

        const subfolders = document.querySelectorAll(`input[data-type="directory"][data-path^="${folderPath}/"]`);
        subfolders.forEach(sf => sf.checked = isChecked);
    }

    updateTally();
});

// --- MANEJO DE COLAPSADO / EXPANDIDO INDIVIDUAL ---
document.getElementById('fileTree').addEventListener('click', (e) => {
    const folderRow = e.target.closest('.folder-row');
    if (!folderRow) return;

    if (e.target.type === 'checkbox') return;

    const folderNode = folderRow.parentNode;
    const contentContainer = folderNode.querySelector('.folder-content');
    const foldIcon = folderRow.querySelector('.fold-icon');

    if (contentContainer) {
        const isCollapsed = contentContainer.classList.toggle('hidden');

        if (isCollapsed) {
            foldIcon.classList.add('-rotate-90');
        } else {
            foldIcon.classList.remove('-rotate-90');
        }
    }
});

// --- MANEJO DE EXPANDIR / CONTRAER TODO ---
document.getElementById('expandAllBtn').addEventListener('click', () => {
    document.querySelectorAll('.folder-content').forEach(el => el.classList.remove('hidden'));
    document.querySelectorAll('.fold-icon').forEach(el => el.classList.remove('-rotate-90'));
});

document.getElementById('collapseAllBtn').addEventListener('click', () => {
    document.querySelectorAll('.folder-content').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.fold-icon').forEach(el => el.classList.add('-rotate-90'));
});

// --- ESTADÍSTICAS (TALLY) ---
function updateTally() {
    const checkedBoxes = document.querySelectorAll('.file-cb:checked');
    let size = 0;

    checkedBoxes.forEach(cb => {
        const fh = fileHandles.find(f => f.path === cb.dataset.path);
        if (fh) size += fh.size;
    });

    document.getElementById('totalSizeDisplay').textContent = `${(size / 1024).toFixed(2)} KB`;
    document.getElementById('totalLinesDisplay').textContent = checkedBoxes.length;

    const warning = document.getElementById('tallyWarning');
    if (size > 350000) warning.textContent = "⚠️ Advertencia: Posible exceso de contexto para el LLM.";
    else warning.textContent = "";
}

// --- FILTROS RÁPIDOS Y BÚSQUEDA ---
const FILTERS = {
    rs: [".rs", "Cargo.toml", "Anchor.toml"],
    next: [".tsx", ".ts", ".js", "next.config.js", "tailwind.config.js", "tsconfig.json", "package.json"],
    ts: [".ts", ".tsx"],
    js: [".js", ".jsx", ".mjs"],
    flutter: [".dart", "pubspec.yaml", "pubspec.lock", "build.gradle", "Info.plist", "Podfile"]
};

document.querySelectorAll('.quick-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const type = btn.dataset.filter;
        const exts = FILTERS[type];

        document.querySelectorAll('.file-cb').forEach(cb => {
            const path = cb.dataset.path.toLowerCase();
            cb.checked = exts.some(ext => path.endsWith(ext));
        });
        updateTally();
    });
});

document.getElementById('clearAllFilters').addEventListener('click', () => {
    document.querySelectorAll('.file-cb').forEach(cb => cb.checked = false);
    updateTally();
});

document.getElementById('selectAllFilters').addEventListener('click', () => {
    document.querySelectorAll('.file-cb').forEach(cb => cb.checked = true);
    updateTally();
});

// Búsqueda en tiempo real (Búsqueda Inteligente por Subcadenas)
// Modificación Atómica: Reemplazo del fuzzy disperso por subcadenas requeridas
document.getElementById('filterInput').addEventListener('input', (e) => {
    const query = e.target.value.trim();
    const treeRoot = document.getElementById('fileTree');

    if (!query) {
        treeRoot.querySelectorAll('.tree-node').forEach(node => {
            node.style.display = '';
        });
        return;
    }

    // Nueva función: Exige que el bloque literal buscado exista en la ruta.
    // Al separar por espacios, "app_ loc" encontrará "app_localizations.dart"
    function isSmartMatch(text, q) {
        if (!text) return false;
        const t = text.toLowerCase();
        const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
        // Cada término/palabra introducida debe estar en el nombre de la ruta de manera intacta
        return terms.every(term => t.includes(term));
    }

    function filterNode(container) {
        let hasVisible = false;
        const nodes = Array.from(container.children).filter(el => el.classList.contains('tree-node'));

        for (let node of nodes) {
            const cb = node.querySelector('input[type="checkbox"]');
            const isFolder = node.querySelector('.folder-content') !== null;
            const path = cb ? cb.dataset.path : "";

            const matches = isSmartMatch(path, query);
            let childMatches = false;

            if (isFolder) {
                const contentContainer = node.querySelector('.folder-content');
                childMatches = filterNode(contentContainer);

                if (matches || childMatches) {
                    node.style.display = '';
                    hasVisible = true;

                    // Solo si hay búsqueda, auto-expandimos la carpeta
                    contentContainer.classList.remove('hidden');
                    const icon = node.querySelector('.fold-icon');
                    if (icon) icon.classList.remove('-rotate-90');
                } else {
                    node.style.display = 'none';
                }
            } else {
                if (matches) {
                    node.style.display = '';
                    hasVisible = true;
                } else {
                    node.style.display = 'none';
                }
            }
        }
        return hasVisible;
    }

    filterNode(treeRoot);
});

// --- DESCARGAR SOLO MAPEO ---
function downloadFile(filename, content) {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

document.getElementById('downloadMapBtn').addEventListener('click', () => {
    const selectedPaths = Array.from(document.querySelectorAll('.file-cb:checked')).map(cb => cb.dataset.path);
    if (!selectedPaths.length) return alert("Selecciona archivos o carpetas primero.");

    const treeString = buildAsciiTree(selectedPaths);
    downloadFile('estructura_proyecto.txt', treeString);
});

// --- COMBINACIÓN Y PROCESAMIENTO FINAL ---
document.getElementById('combineBtn').addEventListener('click', async () => {
    const selectedPaths = Array.from(document.querySelectorAll('.file-cb:checked')).map(cb => cb.dataset.path);
    if (!selectedPaths.length) return alert("Selecciona al menos un archivo.");

    showLoading(true, "Generando Mega-Prompt...");
    let finalOutput = "";

    // 1. Árbol ASCII
    finalOutput += buildAsciiTree(selectedPaths) + "\n\n";

    // 2. Archivos
    const removeCom = document.getElementById('removeComments').checked;
    const minOut = document.getElementById('minifyOutput').checked;

    for (const path of selectedPaths) {
        const fh = fileHandles.find(f => f.path === path);
        let content = await fh.file.text();

        if (removeCom) content = removeComments(path, content);
        if (minOut) content = await minifyCode(path, content);

        finalOutput += `--- FILE: ${path} ---\n${content.trim()}\n\n`;
    }

    document.getElementById('combinedOutput').value = finalOutput;
    document.getElementById('outputSection').classList.remove('hidden');
    document.getElementById('outputSection').scrollIntoView({ behavior: 'smooth' });
    showLoading(false);
});

// --- PRESETS ---
document.getElementById('savePresetBtn').addEventListener('click', () => {
    const name = document.getElementById('presetName').value.trim();
    if (!name) return alert("Ingresa un nombre para el preset.");

    const paths = Array.from(document.querySelectorAll('.file-cb:checked')).map(cb => cb.dataset.path);
    presets[name] = paths;
    localStorage.setItem('source_prompt_presets', JSON.stringify(presets));
    updatePresetSelect();
    document.getElementById('presetName').value = '';
    alert("Preset guardado exitosamente.");
});

document.getElementById('presetSelect').addEventListener('change', (e) => {
    const name = e.target.value;
    if (!presets[name]) return;

    document.querySelectorAll('.file-cb').forEach(cb => cb.checked = false);
    presets[name].forEach(path => {
        const cb = document.querySelector(`.file-cb[data-path="${path}"]`);
        if (cb) cb.checked = true;
    });
    updateTally();
});

document.getElementById('deletePresetBtn').addEventListener('click', () => {
    const sel = document.getElementById('presetSelect');
    const name = sel.value;
    if (!name) return;
    delete presets[name];
    localStorage.setItem('source_prompt_presets', JSON.stringify(presets));
    updatePresetSelect();
});

function updatePresetSelect() {
    const sel = document.getElementById('presetSelect');
    sel.innerHTML = '<option value="">Cargar Preset...</option>';
    Object.keys(presets).forEach(key => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = key;
        sel.appendChild(opt);
    });
}

// --- MISC (Loading, Copiar, Descargar) ---
function showLoading(show, text = "") {
    const overlay = document.getElementById('loadingOverlay');
    document.getElementById('loadingText').textContent = text;
    if (show) overlay.classList.remove('hidden');
    else overlay.classList.add('hidden');
}

document.getElementById('copyBtn').addEventListener('click', () => {
    const el = document.getElementById('combinedOutput');
    el.select();
    document.execCommand('copy');

    const btn = document.getElementById('copyBtn');
    btn.innerHTML = '<i class="fas fa-check mr-2"></i>¡Copiado!';
    setTimeout(() => {
        btn.innerHTML = '<i class="fas fa-copy mr-2"></i>Copiar';
    }, 2000);
});

document.getElementById('downloadBtn').addEventListener('click', () => {
    const text = document.getElementById('combinedOutput').value;
    downloadFile('mega-prompt.txt', text);
});