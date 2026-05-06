const Storage = {
    get: (key) => JSON.parse(localStorage.getItem(key)) || [],
    set: (key, data) => localStorage.setItem(key, JSON.stringify(data))
};

let families = Storage.get('families');
let currentFamilyId = null;

// Canvas state
let isPanning = false;
let panStartX = 0, panStartY = 0;
let canvasOffsetX = 0, canvasOffsetY = 0;
let currentZoom = 1;

// Drag state
let draggedNode = null;
let dragStartX = 0, dragStartY = 0;
let initialNodeX = 0, initialNodeY = 0;

// Nodes context
let relatedToSelectedId = null;
let editingMemberId = null;

document.addEventListener('DOMContentLoaded', () => {
    renderDashboard();
    setupEventListeners();
    setupCanvasEvents();
});

function setupEventListeners() {
    // Modals
    document.querySelectorAll('.close-btn').forEach(btn => {
        btn.addEventListener('click', closeModals);
    });

    window.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal')) {
            closeModals();
        }
    });

    // Dashboard
    document.getElementById('add-family-btn').addEventListener('click', () => {
        document.getElementById('family-name-input').value = '';
        openModal('family-modal');
    });
    
    document.getElementById('save-family-btn').addEventListener('click', createFamily);
    
    // Family View
    document.getElementById('back-btn').addEventListener('click', () => {
        currentFamilyId = null;
        switchView('dashboard-view');
        renderDashboard();
        updateBreadcrumb('Dashboard');
        document.getElementById('add-family-btn').style.display = 'block';
    });

    document.getElementById('top-add-member-btn').addEventListener('click', () => {
        openAddMemberModal(null);
    });

    document.getElementById('save-member-btn').addEventListener('click', addMember);

    // Zoom Controls
    document.getElementById('zoom-in').addEventListener('click', () => setZoom(currentZoom + 0.05));
    document.getElementById('zoom-out').addEventListener('click', () => setZoom(currentZoom - 0.05));
}

function setupCanvasEvents() {
    const container = document.getElementById('canvas-container');
    
    container.addEventListener('mousedown', (e) => {
        if (e.target.closest('.node-card')) return; // handled by node mousedown
        if (e.button !== 0) return; // only left click
        isPanning = true;
        panStartX = e.clientX - canvasOffsetX;
        panStartY = e.clientY - canvasOffsetY;
    });

    window.addEventListener('mousemove', (e) => {
        if (isPanning) {
            canvasOffsetX = e.clientX - panStartX;
            canvasOffsetY = e.clientY - panStartY;
            updateCanvasTransform();
        } else if (draggedNode) {
            const dx = (e.clientX - dragStartX) / currentZoom;
            const dy = (e.clientY - dragStartY) / currentZoom;
            
            draggedNode.member.x = initialNodeX + dx;
            draggedNode.member.y = initialNodeY + dy;
            
            draggedNode.elem.style.transform = `translate(${draggedNode.member.x}px, ${draggedNode.member.y}px)`;
            drawCanvasEdges();
        }
    });

    window.addEventListener('mouseup', () => {
        isPanning = false;
        if (draggedNode) {
            draggedNode.elem.classList.remove('active-drag');
            Storage.set('families', families);
            draggedNode = null;
        }
    });

    container.addEventListener('wheel', (e) => {
        e.preventDefault();
        const zoomDelta = e.deltaY > 0 ? -0.05 : 0.05;
        setZoom(currentZoom + zoomDelta);
    });
}

function setZoom(level) {
    currentZoom = Math.max(0.2, Math.min(1, level));
    document.getElementById('zoom-level').textContent = `${Math.round(currentZoom * 100)}%`;
    updateCanvasTransform();
}

function updateCanvasTransform() {
    const workspace = document.getElementById('canvas-workspace');
    workspace.style.transform = `translate(${canvasOffsetX}px, ${canvasOffsetY}px) scale(${currentZoom})`;
}

function switchView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
}

function updateBreadcrumb(text) {
    document.getElementById('breadcrumb').innerHTML = `<span class="active">${text}</span>`;
}

function openModal(id) {
    document.getElementById(id).classList.add('active');
}

function closeModals() {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
}

function renderDashboard() {
    const grid = document.getElementById('families-grid');
    grid.innerHTML = '';

    if (families.length === 0) {
        grid.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">👨‍👩‍👧‍👦</div>
                <h3>No Families Yet</h3>
                <p>Create your first family to start building your family tree.</p>
            </div>
        `;
        return;
    }

    families.forEach(family => {
        const card = document.createElement('div');
        card.className = 'family-card glass-panel';
        card.style.position = 'relative';
        
        const membersCount = family.members ? family.members.length : 0;
        
        card.innerHTML = `
            <div class="family-action-bar" style="position: absolute; top: 16px; right: 16px; display: flex; gap: 8px; opacity: 0; transition: opacity 0.2s;">
                <button class="node-edit-btn edit-family-btn" data-id="${family.id}" title="Edit Family Name" style="width: 28px; height: 28px; font-size: 14px;">✎</button>
                <button class="node-delete-btn delete-family-btn" data-id="${family.id}" title="Delete Family" style="width: 28px; height: 28px; font-size: 14px;">🗑</button>
            </div>
            <div class="card-icon">${family.name.charAt(0).toUpperCase()}</div>
            <div class="card-info">
                <h3>${family.name}</h3>
                <p>${membersCount} Members</p>
            </div>
            <button class="btn-secondary view-family-btn" data-id="${family.id}">Add Member</button>
        `;

        card.addEventListener('mouseenter', () => {
            const bar = card.querySelector('.family-action-bar');
            if (bar) bar.style.opacity = '1';
        });
        card.addEventListener('mouseleave', () => {
            const bar = card.querySelector('.family-action-bar');
            if (bar) bar.style.opacity = '0';
        });

        grid.appendChild(card);
    });

    document.querySelectorAll('.view-family-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            openFamily(e.target.dataset.id);
        });
    });

    document.querySelectorAll('.edit-family-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            editFamily(e.target.dataset.id);
        });
    });

    document.querySelectorAll('.delete-family-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteFamily(e.target.dataset.id);
        });
    });
}

function editFamily(id) {
    const family = families.find(f => f.id === id);
    if (!family) return;
    
    const newName = prompt("Enter new name for the family:", family.name);
    if (newName && newName.trim() !== "") {
        family.name = newName.trim();
        saveFamilies();
        renderDashboard();
    }
}

function deleteFamily(id) {
    const family = families.find(f => f.id === id);
    if (!family) return;
    
    if (confirm(`Are you sure you want to completely delete the "${family.name}" family?\n\nThis will permanently remove all its members. This action cannot be undone.`)) {
        families = families.filter(f => f.id !== id);
        saveFamilies();
        renderDashboard();
    }
}

function createFamily() {
    const input = document.getElementById('family-name-input');
    const name = input.value.trim();
    if (!name) return alert('Please enter a family name');

    const newFamily = {
        id: Date.now().toString(),
        name,
        members: []
    };

    families.push(newFamily);
    Storage.set('families', families);
    
    closeModals();
    renderDashboard();
}

function openFamily(id) {
    currentFamilyId = id;
    const family = families.find(f => f.id === id);
    
    document.getElementById('add-family-btn').style.display = 'none';
    updateBreadcrumb(`Dashboard / ${family.name}`);
    
    // Reset canvas view
    canvasOffsetX = 0;
    canvasOffsetY = 0;
    setZoom(1);
    
    switchView('family-view');
    renderCanvas();
}

function renderCanvas() {
    const family = families.find(f => f.id === currentFamilyId);
    const nodesContainer = document.getElementById('canvas-nodes');
    nodesContainer.innerHTML = '';
    
    // Check if empty
    if (!family.members || family.members.length === 0) {
        nodesContainer.innerHTML = `
            <div class="center-btn-wrapper">
                <div class="empty-state glass-panel" style="padding: 50px 40px; width: 450px; text-align: center; border-radius: 16px;">
                    <div class="empty-icon" style="font-size: 56px; margin-bottom: 20px;">👨‍👩‍👧‍👦</div>
                    <h3 style="font-size: 24px; margin-bottom: 12px;">No Members Yet</h3>
                    <p style="color: var(--text-secondary); font-size: 16px; line-height: 1.5; margin-bottom: 0;">Start building your family tree by clicking the <strong>Add Member</strong> button in the top right corner.</p>
                </div>
            </div>
        `;
        drawCanvasEdges();
        return;
    }

    family.members.forEach(member => {
        const node = document.createElement('div');
        node.className = 'node-card';
        node.style.transform = `translate(${member.x}px, ${member.y}px)`;
        
        const avatarClass = member.gender === 'Male' ? 'male' : member.gender === 'Female' ? 'female' : '';
        const roleDisplay = getRoleName(member.relationType, member.gender);
        
        let relativeText = '';
        if (member.relatedToId) {
            const rel = family.members.find(m => m.id === member.relatedToId);
            if (rel) {
                if (['son', 'daughter'].includes(member.relationType)) {
                    const spouse = family.members.find(s => 
                        (s.relatedToId === rel.id && ['husband', 'wife'].includes(s.relationType)) ||
                        (rel.relatedToId === s.id && ['husband', 'wife'].includes(rel.relationType))
                    );
                    if (spouse) {
                        relativeText = `<div class="node-relative" style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">${roleDisplay} of <strong>${rel.name}</strong> & <strong>${spouse.name}</strong></div>`;
                    } else {
                        relativeText = `<div class="node-relative" style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">${roleDisplay} of <strong>${rel.name}</strong></div>`;
                    }
                } else {
                    relativeText = `<div class="node-relative" style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">${roleDisplay} of <strong>${rel.name}</strong></div>`;
                }
            }
        } else {
            relativeText = `<div class="node-relative" style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">Primary Member</div>`;
        }

        node.innerHTML = `
            <div class="node-avatar ${avatarClass}">${member.name.charAt(0).toUpperCase()}</div>
            <div class="node-info">
                <div class="node-name" title="${member.name}">${member.name}</div>
                ${relativeText}
                ${member.career ? `<div class="node-career" style="font-size: 12px; color: var(--accent); margin-top: 6px; font-weight: 500;">💼 ${member.career}</div>` : ''}
                <div class="node-gender" style="font-size: 11px; color: var(--text-secondary); margin-top: 2px;">👤 ${member.gender}</div>
            </div>
            <div class="node-action-bar">
                <div class="node-edit-btn" title="Edit Member">✏️</div>
                <div class="node-add-btn" title="Add Relative">+</div>
                <div class="node-delete-btn" title="Remove Member">&times;</div>
            </div>
        `;

        // Node drag events
        node.addEventListener('mousedown', (e) => {
            if (e.target.closest('.node-action-bar')) return;
            
            draggedNode = { elem: node, member };
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            initialNodeX = member.x;
            initialNodeY = member.y;
            node.classList.add('active-drag');
            e.stopPropagation();
        });

        // Add relative event
        node.querySelector('.node-add-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            openAddMemberModal(member.id);
        });
        
        // Edit member event
        node.querySelector('.node-edit-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            editMemberModal(member.id);
        });

        // Delete event
        node.querySelector('.node-delete-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm(`Remove ${member.name} from the family?`)) {
                deleteMember(member.id);
            }
        });

        nodesContainer.appendChild(node);
    });

    drawCanvasEdges();
}

function drawCanvasEdges() {
    const family = families.find(f => f.id === currentFamilyId);
    const svg = document.getElementById('canvas-edges');
    
    // Add a beautiful gradient definition for the connecting lines
    svg.innerHTML = `
        <defs>
            <linearGradient id="edgeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.6"/>
                <stop offset="100%" stop-color="#ec4899" stop-opacity="0.6"/>
            </linearGradient>
        </defs>
    `;

    if (!family || !family.members) return;

    family.members.forEach(m => {
        if (m.relatedToId) {
            const parent = family.members.find(p => p.id === m.relatedToId);
            if (parent) {
                const x1 = m.x + 5000;
                const y1 = m.y + 5000;
                const x2 = parent.x + 5000;
                const y2 = parent.y + 5000;

                const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
                let d = '';
                
                if (['husband', 'wife'].includes(m.relationType)) {
                    // Straight horizontal line connecting spouses
                    d = `M ${x1} ${y1} L ${x2} ${y2}`;
                } else if (['brother', 'sister'].includes(m.relationType)) {
                    // Siblings horizontal bracket
                    const midY = y1 - 100;
                    d = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
                } else {
                    // Parent - Child (Vertical Bracket)
                    const pNode = y1 > y2 ? parent : m;
                    const cNode = y1 > y2 ? m : parent;
                    
                    let startX = pNode.x + 5000;
                    const startY = pNode.y + 5000;
                    const endX = cNode.x + 5000;
                    const endY = cNode.y + 5000;

                    // If parent has a spouse, originate line from the midpoint between them
                    const spouse = family.members.find(s => 
                        (s.relatedToId === pNode.id && ['husband', 'wife'].includes(s.relationType)) ||
                        (pNode.relatedToId === s.id && ['husband', 'wife'].includes(pNode.relationType))
                    );

                    if (spouse) {
                        startX = (pNode.x + spouse.x) / 2 + 5000;
                    }
                    
                    const midY = (startY + endY) / 2;
                    d = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
                }
                
                path.setAttribute("d", d);
                path.setAttribute("stroke", "url(#edgeGrad)");
                path.setAttribute("stroke-width", "3.5");
                path.setAttribute("fill", "none");
                path.setAttribute("stroke-linejoin", "round");
                
                svg.appendChild(path);
            }
        }
    });
}

function openAddMemberModal(relatedToId) {
    editingMemberId = null;
    relatedToSelectedId = relatedToId;
    
    document.querySelector('#member-modal h3').textContent = 'Add Family Member';
    document.getElementById('save-member-btn').textContent = 'Add Member';
    
    const family = families.find(f => f.id === currentFamilyId);
    const relatedGroup = document.getElementById('related-to-group');
    const relationInput = document.getElementById('member-relation-input');
    const relatedSelect = document.getElementById('member-related-to-input');

    document.getElementById('member-name-input').value = '';
    document.getElementById('member-career-input').value = '';
    document.getElementById('member-gender').value = 'Male';

    relatedGroup.style.display = 'flex';
    relationInput.parentElement.style.display = 'flex';
    relationInput.disabled = false;
    relationInput.innerHTML = `
        <option value="son">Son</option>
        <option value="daughter">Daughter</option>
        <option value="brother">Brother</option>
        <option value="sister">Sister</option>
        <option value="father">Father</option>
        <option value="mother">Mother</option>
        <option value="husband">Husband</option>
        <option value="wife">Wife</option>
    `;
    
    relatedSelect.innerHTML = '';
    
    if (!family.members || family.members.length === 0) {
        const opt = document.createElement('option');
        opt.value = "";
        opt.textContent = "None (First Member)";
        relatedSelect.appendChild(opt);
        relatedSelect.disabled = true; // Disable since there are no other members
    } else {
        relatedSelect.disabled = false;
        family.members.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = m.name;
            if (m.id === relatedToId) opt.selected = true;
            relatedSelect.appendChild(opt);
        });
        
        if (!relatedToId && family.members.length > 0) {
            relatedSelect.value = family.members[0].id;
        }
    }

    openModal('member-modal');
}

function editMemberModal(memberId) {
    editingMemberId = memberId;
    const family = families.find(f => f.id === currentFamilyId);
    const member = family.members.find(m => m.id === memberId);
    
    document.getElementById('member-name-input').value = member.name;
    document.getElementById('member-career-input').value = member.career || '';
    document.getElementById('member-gender').value = member.gender || 'Male';
    
    document.querySelector('#member-modal h3').textContent = 'Edit Family Member';
    document.getElementById('save-member-btn').textContent = 'Save Changes';
    
    const relatedGroup = document.getElementById('related-to-group');
    const relationInput = document.getElementById('member-relation-input');
    const relatedSelect = document.getElementById('member-related-to-input');
    
    relatedGroup.style.display = 'flex';
    relationInput.parentElement.style.display = 'flex';
    relationInput.disabled = false;
    relationInput.value = member.relationType;
    
    relatedSelect.innerHTML = '';
    
    if (family.members.length === 1) { // Only this member exists
        const opt = document.createElement('option');
        opt.value = "";
        opt.textContent = "None (Primary Member)";
        relatedSelect.appendChild(opt);
        relatedSelect.disabled = true;
    } else {
        relatedSelect.disabled = false;
        let foundRelated = false;
        family.members.forEach(m => {
            if (m.id === memberId) return;
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = m.name;
            if (m.id === member.relatedToId) {
                opt.selected = true;
                foundRelated = true;
            }
            relatedSelect.appendChild(opt);
        });
        if (!foundRelated) {
            const opt = document.createElement('option');
            opt.value = "";
            opt.textContent = "None";
            relatedSelect.insertBefore(opt, relatedSelect.firstChild);
            relatedSelect.value = "";
        }
    }
    
    openModal('member-modal');
}

function applyAutoLayout(family) {
    if (!family.members || family.members.length === 0) return;
    
    family.members.forEach(m => m.tempLevel = null);
    const root = family.members[0];
    root.tempLevel = 0;
    
    let queue = [root];
    while(queue.length > 0) {
        let curr = queue.shift();
        
        let edges = family.members.filter(m => m.relatedToId === curr.id);
        edges.forEach(m => {
            if (m.tempLevel === null) {
                if (['husband', 'wife', 'brother', 'sister'].includes(m.relationType)) m.tempLevel = curr.tempLevel;
                else if (['son', 'daughter'].includes(m.relationType)) m.tempLevel = curr.tempLevel + 1;
                else if (['father', 'mother'].includes(m.relationType)) m.tempLevel = curr.tempLevel - 1;
                else m.tempLevel = curr.tempLevel;
                queue.push(m);
            }
        });
        
        if (curr.relatedToId) {
            let target = family.members.find(m => m.id === curr.relatedToId);
            if (target && target.tempLevel === null) {
                if (['husband', 'wife', 'brother', 'sister'].includes(curr.relationType)) target.tempLevel = curr.tempLevel;
                else if (['son', 'daughter'].includes(curr.relationType)) target.tempLevel = curr.tempLevel - 1;
                else if (['father', 'mother'].includes(curr.relationType)) target.tempLevel = curr.tempLevel + 1;
                else target.tempLevel = curr.tempLevel;
                queue.push(target);
            }
        }
    }
    
    family.members.forEach(m => {
        if (m.tempLevel === null) m.tempLevel = 0;
    });

    const levelsMap = {};
    family.members.forEach(m => {
        if (!levelsMap[m.tempLevel]) levelsMap[m.tempLevel] = [];
        levelsMap[m.tempLevel].push(m);
    });

    const posLevels = Object.keys(levelsMap).map(Number).filter(l => l >= 0).sort((a,b) => a - b);
    const negLevels = Object.keys(levelsMap).map(Number).filter(l => l < 0).sort((a,b) => b - a);

    const layoutLevel = (level, isPositive) => {
        let nodes = levelsMap[level];
        let placed = new Set();
        let groups = {}; 
        
        nodes.forEach(n => {
            if (placed.has(n.id)) return;
            
            let spouse = nodes.find(s => 
                !placed.has(s.id) &&
                ((s.relatedToId === n.id && ['husband', 'wife'].includes(s.relationType)) ||
                (n.relatedToId === s.id && ['husband', 'wife'].includes(n.relationType)))
            );
            
            let centerTargetId = 'root';
            
            if (isPositive && level > 0) {
                let p = family.members.find(m => (n.relatedToId === m.id && ['son', 'daughter'].includes(n.relationType)) || 
                                                 (m.relatedToId === n.id && ['father', 'mother'].includes(m.relationType)));
                if (!p && spouse) {
                    p = family.members.find(m => (spouse.relatedToId === m.id && ['son', 'daughter'].includes(spouse.relationType)) || 
                                                 (m.relatedToId === spouse.id && ['father', 'mother'].includes(m.relationType)));
                }
                if (p) centerTargetId = p.id;
            } 
            else if (!isPositive) {
                let c = family.members.find(m => (n.relatedToId === m.id && ['father', 'mother'].includes(n.relationType)) || 
                                                 (m.relatedToId === n.id && ['son', 'daughter'].includes(m.relationType)));
                if (!c && spouse) {
                    c = family.members.find(m => (spouse.relatedToId === m.id && ['father', 'mother'].includes(spouse.relationType)) || 
                                                 (m.relatedToId === spouse.id && ['son', 'daughter'].includes(m.relationType)));
                }
                if (c) centerTargetId = c.id;
            }

            if (!groups[centerTargetId]) groups[centerTargetId] = [];
            
            if (spouse) {
                groups[centerTargetId].push([n, spouse]);
                placed.add(n.id);
                placed.add(spouse.id);
            } else {
                groups[centerTargetId].push([n]);
                placed.add(n.id);
            }
        });

        let currentY = level * 350;
        let currentX = -100000;
        
        let targetKeys = Object.keys(groups);
        targetKeys.sort((a, b) => {
            if (a === 'root') return -1;
            if (b === 'root') return 1;
            let nodeA = family.members.find(m => m.id === a);
            let nodeB = family.members.find(m => m.id === b);
            return (nodeA?.x || 0) - (nodeB?.x || 0);
        });

        if (level === 0) {
            let totalW = 0;
            targetKeys.forEach(k => {
                let g = groups[k];
                totalW += g.reduce((sum, c) => sum + (c.length === 2 ? 600 : 280), 0) + (g.length - 1) * 100;
                totalW += 100;
            });
            currentX = -totalW / 2;
        }

        targetKeys.forEach(k => {
            let groupClusters = groups[k];
            let groupWidth = groupClusters.reduce((sum, c) => sum + (c.length === 2 ? 600 : 280), 0) + (groupClusters.length - 1) * 100;
            let groupStartX = currentX;

            if (k !== 'root') {
                let targetNode = family.members.find(m => m.id === k);
                if (targetNode) {
                    let targetSpouse = family.members.find(s => 
                        (s.relatedToId === k && ['husband', 'wife'].includes(s.relationType)) ||
                        (targetNode.relatedToId === s.id && ['husband', 'wife'].includes(targetNode.relationType))
                    );
                    let targetCenterX = targetNode.x;
                    if (targetSpouse && targetSpouse.x !== undefined) {
                        targetCenterX = (targetNode.x + targetSpouse.x) / 2;
                    }
                    groupStartX = targetCenterX - (groupWidth / 2);
                }
            }
            
            if (groupStartX < currentX + 100) {
                groupStartX = currentX + 100;
            }

            let gx = groupStartX;
            groupClusters.forEach(c => {
                if (c.length === 2) {
                    c[0].x = gx + 140;
                    c[1].x = gx + 140 + 320;
                    c[0].y = currentY;
                    c[1].y = currentY;
                    gx += 600 + 100;
                } else {
                    c[0].x = gx + 140;
                    c[0].y = currentY;
                    gx += 280 + 100;
                }
            });
            
            currentX = gx;
        });
    };

    posLevels.forEach(l => layoutLevel(l, true));
    negLevels.forEach(l => layoutLevel(l, false));
}

function addMember() {
    const name = document.getElementById('member-name-input').value.trim();
    let gender = document.getElementById('member-gender').value;
    const career = document.getElementById('member-career-input').value.trim();
    let relationType = document.getElementById('member-relation-input').value;
    
    if (['son', 'brother', 'father', 'husband'].includes(relationType)) gender = 'Male';
    if (['daughter', 'sister', 'mother', 'wife'].includes(relationType)) gender = 'Female';
    const family = families.find(f => f.id === currentFamilyId);

    if (!name) return alert('Please enter a name');

    let relatedToId = null;
    let x = 0;
    let y = 0;

    relatedToId = document.getElementById('member-related-to-input').value;
    if (relatedToId === "") relatedToId = null; // empty value means no relative

    if (editingMemberId) {
        const member = family.members.find(m => m.id === editingMemberId);
        if (member) {
            member.name = name;
            member.gender = gender;
            member.career = career;
            member.relationType = relationType;
            member.relatedToId = relatedToId;
        }
        applyAutoLayout(family);
        Storage.set('families', families);
        closeModals();
        renderCanvas();
        return;
    }

    const newMember = {
        id: Date.now().toString(),
        name,
        gender,
        career,
        relationType,
        relatedToId,
        x,
        y
    };

    if (!family.members) family.members = [];
    family.members.push(newMember);
    
    applyAutoLayout(family);
    Storage.set('families', families);
    closeModals();
    renderCanvas();
    
    // Pan to new member if it's not the first one
    if (family.members.length > 1) {
        const inserted = family.members.find(m => m.id === newMember.id);
        canvasOffsetX = -inserted.x;
        canvasOffsetY = -inserted.y;
        updateCanvasTransform();
    }
}

function deleteMember(id) {
    const family = families.find(f => f.id === currentFamilyId);
    
    // Remove the member
    family.members = family.members.filter(m => m.id !== id);
    
    // Unlink dependents
    family.members.forEach(m => {
        if (m.relatedToId === id) {
            m.relatedToId = null;
        }
    });

    applyAutoLayout(family);
    Storage.set('families', families);
    renderCanvas();
}

function getRoleName(relation, gender) {
    if (relation === 'Head') return 'Primary Member';
    if (['son', 'daughter', 'brother', 'sister', 'father', 'mother', 'husband', 'wife'].includes(relation)) {
        return relation.charAt(0).toUpperCase() + relation.slice(1);
    }
    return relation;
}
