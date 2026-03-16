const API = 'http://localhost:3000/api';

function showMessage(msg, type = 'success') {
    const div = document.getElementById('messages');
    const el = document.createElement('div');
    el.className = `message ${type}`;
    el.textContent = msg;
    div.appendChild(el);
    setTimeout(() => el.remove(), 5000);
}

function showPage(pageName) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    document.getElementById(`${pageName}-page`).classList.add('active');
    event.target.classList.add('active');

    switch(pageName) {
        case 'dashboard': loadDashboard(); break;
        case 'departments': loadDepartments(); break;
        case 'categories': loadCategories(); break;
        case 'employees': loadEmployees(); break;
        case 'payroll': loadPayrollRecords(); break;
    }
}

async function loadDashboard() {
    try {
        const res = await fetch(`${API}/dashboard/stats`);
        const data = await res.json();
        const stats = data.data?.summary || {};
        
        document.getElementById('dashboard-stats').innerHTML = `
            <p>Total Employees: ${stats.totalEmployees || 0}</p>
            <p>Permanent: ${stats.permanentEmployees || 0}</p>
            <p>Contract: ${stats.contractEmployees || 0}</p>
            <p>Departments: ${stats.totalDepartments || 0}</p>
        `;
    } catch (error) {
        showMessage('Failed to load dashboard', 'error');
    }
}

async function loadDepartments() {
    try {
        const res = await fetch(`${API}/departments`);
        const data = await res.json();
        const depts = data.data || [];
        
        const tbody = document.getElementById('departments-list');
        if (depts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3">No departments</td></tr>';
        } else {
            tbody.innerHTML = depts.map(d => `
                <tr>
                    <td>${d.department_id}</td>
                    <td>${d.department_name}</td>
                    <td>${d.employee_count || 0}</td>
                </tr>
            `).join('');
        }
    } catch (error) {
        showMessage('Failed to load departments', 'error');
    }
}

async function loadCategories() {
    try {
        const res = await fetch(`${API}/salary-categories`);
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.message || 'Failed to fetch categories');
        }
        const data = await res.json();
        const cats = data.data || [];
        
        const tbody = document.getElementById('categories-list');
        if (cats.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">No categories</td></tr>';
        } else {
            tbody.innerHTML = cats.map(c => `
                <tr>
                    <td>${c.category_id}</td>
                    <td>${c.category_name}</td>
                    <td>€${parseFloat(c.base_salary || 0).toFixed(2)}</td>
                    <td>${parseFloat(c.yearly_increment_percentage || 0).toFixed(2)}%</td>
                    <td>€${parseFloat(c.research_bonus || 0).toFixed(2)}</td>
                    <td>€${parseFloat(c.library_bonus || 0).toFixed(2)}</td>
                </tr>
            `).join('');
        }
    } catch (error) {
        showMessage('Failed to load categories', 'error');
    }
}

async function hireEmployee() {
    try {
        const data = {
            first_name: document.getElementById('hire-firstname').value,
            last_name: document.getElementById('hire-lastname').value,
            marital_status: document.getElementById('hire-marital').value,
            children_count: document.getElementById('hire-children').value,
            hire_date: document.getElementById('hire-date').value,
            phone: document.getElementById('hire-phone').value,
            address: document.getElementById('hire-address').value,
            bank_account: document.getElementById('hire-bank-account').value,
            bank_name: document.getElementById('hire-bank-name').value,
            department_id: document.getElementById('hire-dept').value,
            category_id: document.getElementById('hire-category').value,
            staff_category: document.getElementById('hire-staff').value,
            type_of_contract: document.getElementById('hire-contract').value,
            children: []
        };

        // collect children details from dynamic rows
        document.querySelectorAll('#children-list .child-row').forEach(row => {
            const fname = row.querySelector('.child-first').value;
            const lname = row.querySelector('.child-last').value;
            const bdate = row.querySelector('.child-birth').value;
            if (bdate) data.children.push({ first_name: fname || null, last_name: lname || null, birth_date: bdate });
        });
        // choose endpoint based on contract type
        const endpoint = data.type_of_contract === 'contract' ? 'register-contract' : 'hire-permanent';
        const res = await fetch(`${API}/employees/${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await res.json();
        if (result.success) {
            showMessage(`Employee hired successfully! ID: ${result.data?.employee_id}`, 'success');
            loadEmployees();
            // Clear form
            document.getElementById('hire-firstname').value = '';
            document.getElementById('hire-lastname').value = '';
            // clear children UI
            document.getElementById('children-list').innerHTML = '';
            document.getElementById('hire-children').value = 0;
        } else {
            showMessage(result.message, 'error');
        }
    } catch (error) {
        showMessage('Failed to hire employee', 'error');
    }
}

function addChildRow(prefill = {}) {
    const id = Date.now();
    const container = document.getElementById('children-list');
    const div = document.createElement('div');
    div.className = 'child-row';
    div.style.display = 'flex';
    div.style.gap = '8px';
    div.style.marginBottom = '8px';
    div.innerHTML = `
        <input placeholder="First name" class="child-first" value="${prefill.first_name||''}" />
        <input placeholder="Last name" class="child-last" value="${prefill.last_name||''}" />
        <input type="date" class="child-birth" value="${prefill.birth_date||''}" />
        <button type="button" class="btn btn-danger" onclick="removeChildRow(this)">Remove</button>
    `;
    container.appendChild(div);
    updateChildrenCount();
}

// --- Edit children helpers (separate container) ---
function addChildRowEdit(prefill = {}) {
    const container = document.getElementById('edit-children-list');
    const div = document.createElement('div');
    div.className = 'child-row-edit';
    div.style.display = 'flex';
    div.style.gap = '8px';
    div.style.marginBottom = '8px';
    div.innerHTML = `
        <input placeholder="First name" class="child-first-edit" value="${prefill.first_name||''}" />
        <input placeholder="Last name" class="child-last-edit" value="${prefill.last_name||''}" />
        <input type="date" class="child-birth-edit" value="${prefill.birth_date||''}" />
        <button type="button" class="btn btn-danger" onclick="removeChildRowEdit(this)">Remove</button>
    `;
    container.appendChild(div);
}

function removeChildRowEdit(btn) {
    const row = btn.parentElement;
    if (row) row.remove();
}

function updateChildrenCount() {
    const cnt = document.querySelectorAll('#children-list .child-row').length;
    const el = document.getElementById('hire-children');
    if (el) el.value = cnt;
}

// --- Edit modal handlers ---
async function openEditModal(employeeId) {
    const modal = document.getElementById('edit-modal');
    if (!modal) return;
    document.getElementById('edit-employee-id').value = employeeId;

    try {
        // fetch employee details
        const res = await fetch(`${API}/employees/${employeeId}`);
        const r = await res.json();
        if (!r.success) {
            showMessage('Failed to load employee', 'error');
            return;
        }
        const e = r.data;

        document.getElementById('edit-firstname').value = e.first_name || '';
        document.getElementById('edit-lastname').value = e.last_name || '';
        document.getElementById('edit-marital').value = e.marital_status || 'single';
        document.getElementById('edit-hiredate').value = e.hire_date ? e.hire_date.split('T')[0] : '';
        document.getElementById('edit-staff').value = e.staff_category || 'administrative';
        document.getElementById('edit-contract').value = e.type_of_contract || 'permanent';
        document.getElementById('edit-dept').value = e.department_id || '';
        document.getElementById('edit-category').value = e.category_id || '';
        document.getElementById('edit-phone').value = e.phone || '';
        document.getElementById('edit-address').value = e.address || '';
        document.getElementById('edit-bank-account').value = e.bank_account || '';
        document.getElementById('edit-bank-name').value = e.bank_name || '';

        // fetch children
        const cres = await fetch(`${API}/employees/${employeeId}/children`);
        const cd = await cres.json();
        const clist = cd.data || [];
        document.getElementById('edit-children-list').innerHTML = '';
        for (const c of clist) addChildRowEdit({ first_name: c.first_name, last_name: c.last_name, birth_date: c.birth_date ? c.birth_date.split('T')[0] : '' });

        modal.style.display = 'flex';
    } catch (err) {
        showMessage('Failed to open edit modal', 'error');
    }
}

function closeEditModal() {
    const modal = document.getElementById('edit-modal');
    if (!modal) return;
    modal.style.display = 'none';
}

async function submitEditForm() {
    try {
        const empId = parseInt(document.getElementById('edit-employee-id').value);
        const payload = {
            first_name: document.getElementById('edit-firstname').value,
            last_name: document.getElementById('edit-lastname').value,
            marital_status: document.getElementById('edit-marital').value,
            hire_date: document.getElementById('edit-hiredate').value,
            staff_category: document.getElementById('edit-staff').value,
            type_of_contract: document.getElementById('edit-contract').value,
            department_id: document.getElementById('edit-dept').value || null,
            category_id: document.getElementById('edit-category').value || null,
            phone: document.getElementById('edit-phone').value,
            address: document.getElementById('edit-address').value,
            bank_account: document.getElementById('edit-bank-account').value,
            bank_name: document.getElementById('edit-bank-name').value,
            children: []
        };

        document.querySelectorAll('#edit-children-list .child-row-edit').forEach(row => {
            const fname = row.querySelector('.child-first-edit').value;
            const lname = row.querySelector('.child-last-edit').value;
            const bdate = row.querySelector('.child-birth-edit').value;
            if (bdate) payload.children.push({ first_name: fname || null, last_name: lname || null, birth_date: bdate });
        });

        const res = await fetch(`${API}/employees/${empId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await res.json();
        if (!res.ok || !result.success) {
            showMessage(result.message || 'Failed to update employee', 'error');
            return;
        }

        showMessage('Employee updated', 'success');
        closeEditModal();
        loadEmployees();
    } catch (err) {
        showMessage('Failed to update employee', 'error');
    }
}

function removeChildRow(btn) {
    const row = btn.parentElement;
    if (row) row.remove();
    updateChildrenCount();
}

function updateChildrenCount() {
    const cnt = document.querySelectorAll('#children-list .child-row').length;
    const el = document.getElementById('hire-children');
    if (el) el.value = cnt;
}

async function terminateEmployee() {
    const id = document.getElementById('terminate-id').value;
    const terminationDate = document.getElementById('terminate-date').value;
    
    if (!id || !terminationDate) {
        showMessage('Please provide employee ID and termination date', 'error');
        return;
    }
    
    // Validate termination date is last day of month
    const date = new Date(terminationDate);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
    if (date.getDate() !== lastDay.getDate()) {
        showMessage('Termination date must be the last day of the month!', 'error');
        return;
    }
    
    if (!confirm(`Are you sure you want to terminate employee ${id}?`)) return;
    
    try {
        const res = await fetch(`${API}/employees/${id}/terminate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ termination_date: terminationDate })
        });
        
        const result = await res.json();
        if (result.success) {
            showMessage('Employee terminated successfully', 'success');
            loadEmployees();
            // Clear form
            document.getElementById('terminate-id').value = '';
            document.getElementById('terminate-date').value = '2025-12-31';
        } else {
            showMessage(result.message, 'error');
        }
    } catch (error) {
        showMessage('Failed to terminate employee', 'error');
    }
}

async function updateSalaries() {
    try {
        const catId = document.getElementById('update-cat-id').value;
        const baseSalary = document.getElementById('update-base').value;
        const research = document.getElementById('update-research').value;
        const library = document.getElementById('update-library').value;
        
        if (!catId || !baseSalary) {
            showMessage('Category ID and Base Salary are required', 'error');
            return;
        }
        
        const data = {
            category_id: catId,
            base_salary: baseSalary
        };
        
        if (research) data.research_bonus = research;
        if (library) data.library_bonus = library;
        
        const res = await fetch(`${API}/salary-categories/update-salaries`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        const result = await res.json();
        if (result.success) {
            showMessage(`Salaries updated! Increase: €${result.data?.increase || 0}`, 'success');
            loadCategories();
        } else {
            showMessage(result.message, 'error');
        }
    } catch (error) {
        showMessage('Failed to update salaries', 'error');
    }
}

async function loadEmployees() {
    try {
        const res = await fetch(`${API}/employees`);
        const data = await res.json();
        const emps = data.data || [];
        
        const tbody = document.getElementById('employees-list');
        if (emps.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">No employees</td></tr>';
        } else {
            tbody.innerHTML = emps.map(e => `
                <tr>
                    <td>${e.employee_id}</td>
                    <td>${e.first_name} ${e.last_name}</td>
                    <td>${e.department_name || 'N/A'}</td>
                    <td>${e.category_name || 'N/A'}</td>
                    <td>${e.staff_category || 'N/A'}</td>
                        <td>${e.type_of_contract || 'N/A'}</td>
                        <td style="display:flex; gap:6px;">${e.type_of_contract === 'contract' ? '<button class="btn btn-sm btn-primary" onclick="openContractModal(' + e.employee_id + ')">Add Contract</button>' : ''}
                            <button class="btn btn-sm" onclick="openEditModal(${e.employee_id})">Edit</button>
                        </td>
                    </tr>
                `).join('');
        }
    } catch (error) {
        showMessage('Failed to load employees', 'error');
    }
}

// --- Contract modal handlers ---
function openContractModal(employeeId) {
    const modal = document.getElementById('contract-modal');
    if (!modal) return;
    document.getElementById('contract-employee-id').value = employeeId;
    document.getElementById('contract-start').value = '';
    document.getElementById('contract-end').value = '';
    document.getElementById('contract-base').value = '';
    modal.style.display = 'flex';
}

function closeContractModal() {
    const modal = document.getElementById('contract-modal');
    if (!modal) return;
    modal.style.display = 'none';
}

async function submitContractForm() {
    try {
        const employee_id = parseInt(document.getElementById('contract-employee-id').value);
        const start_date = document.getElementById('contract-start').value;
        const end_date = document.getElementById('contract-end').value;
        const base_salary = parseFloat(document.getElementById('contract-base').value);

        if (!employee_id || !start_date || !end_date || !base_salary) {
            showMessage('Please fill all contract fields', 'error');
            return;
        }

        // Validate start date is first day
        const s = new Date(start_date);
        if (s.getDate() !== 1) {
            showMessage('Start date must be the first day of the month', 'error');
            return;
        }

        // Validate end > start
        const e = new Date(end_date);
        if (e <= s) {
            showMessage('End date must be after start date', 'error');
            return;
        }

        if (isNaN(base_salary) || base_salary <= 0) {
            showMessage('Base salary must be a positive number', 'error');
            return;
        }

        const res = await fetch(`${API}/employees/add-contract`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ employee_id, start_date, end_date, base_salary })
        });

        const result = await res.json();
        if (!res.ok || !result.success) {
            showMessage(result.message || 'Failed to add contract', 'error');
            return;
        }

        showMessage(result.message || 'Contract created', 'success');
        closeContractModal();
        loadEmployees();
    } catch (error) {
        showMessage('Failed to create contract', 'error');
    }
}

async function generatePayroll() {
    const month = parseInt(document.getElementById('payroll-month').value);
    const year = parseInt(document.getElementById('payroll-year').value);
    
    if (!month || !year) {
        showMessage('Enter month and year', 'error');
        return;
    }
    
    try {
        const res = await fetch(`${API}/payroll/generate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentMonth: month, paymentYear: year })
        });
        
        const data = await res.json();
        
        if (res.ok) {
            showMessage(data.message || 'Payroll generated');
            loadPayrollRecords();
        } else {
            showMessage(data.message || 'Failed', 'error');
        }
    } catch (error) {
        showMessage('Failed to generate payroll', 'error');
    }
}

async function calculateSalaryBreakdown() {
    try {
        const inputId = document.getElementById('calc-employee-id').value;
        if (!inputId) {
            showMessage('Please enter Employee ID or Payroll Record ID', 'error');
            return;
        }
        
        // Try as payroll_id first (if > 100), otherwise as employee_id
        const bodyData = parseInt(inputId) > 100 ? 
            { payroll_id: inputId } : 
            { employee_id: inputId };
        
        const res = await fetch(`${API}/payroll/calculate-salary`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyData)
        });
        
        const result = await res.json();
        if (!result.success) {
            showMessage(result.message, 'error');
            return;
        }
        
        const b = result.data;
        const breakdownDiv = document.getElementById('salary-breakdown');
        breakdownDiv.innerHTML = `
            <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
                <h4>${b.employee_name} - ${b.category} (${b.type_of_contract})</h4>
                <table style="width: 100%; margin-top: 10px;">
                    <tr><td><strong>Base Salary:</strong></td><td>€${parseFloat(b.base_salary || 0).toFixed(2)}</td></tr>
                    ${b.yearly_increment > 0 ? `<tr><td><strong>+ Yearly Increment:</strong></td><td>€${parseFloat(b.yearly_increment).toFixed(2)}</td></tr>` : ''}
                    ${b.base_salary_with_increment ? `<tr><td><strong>= Base with Increment:</strong></td><td>€${parseFloat(b.base_salary_with_increment).toFixed(2)}</td></tr>` : ''}
                    ${b.family_allowance > 0 ? `<tr><td><strong>+ Family Allowance:</strong></td><td>€${parseFloat(b.family_allowance).toFixed(2)}</td></tr>` : ''}
                    ${b.research_bonus > 0 ? `<tr><td><strong>+ Research Bonus:</strong></td><td>€${parseFloat(b.research_bonus).toFixed(2)}</td></tr>` : ''}
                    ${b.library_bonus > 0 ? `<tr><td><strong>+ Library Bonus:</strong></td><td>€${parseFloat(b.library_bonus).toFixed(2)}</td></tr>` : ''}
                    <tr style="border-top: 2px solid #667eea; font-size: 1.2em;"><td><strong>= TOTAL:</strong></td><td><strong>€${parseFloat(b.total_amount).toFixed(2)}</strong></td></tr>
                </table>
            </div>
        `;
    } catch (error) {
        showMessage('Failed to calculate salary breakdown', 'error');
    }
}

async function loadPayrollRecords() {
    try {
        const res = await fetch(`${API}/payroll/records`);
        if (!res.ok) {
            const error = await res.json();
            throw new Error(error.message || 'Failed to fetch payroll records');
        }
        const data = await res.json();
        const records = data.data || [];
        
        const tbody = document.getElementById('payroll-list');
        if (records.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4">No records</td></tr>';
        } else {
            tbody.innerHTML = records.map(r => `
                <tr>
                    <td>${r.payroll_id}</td>
                    <td>${r.employee_name || 'N/A'}</td>
                    <td>${new Date(r.date_paid).toLocaleDateString()}</td>
                    <td>€${parseFloat(r.total_amount || 0).toFixed(2)}</td>
                </tr>
            `).join('');
        }
    } catch (error) {
        showMessage('Failed to load payroll records', 'error');
    }
}

async function loadReport(queryName) {
    try {
        const res = await fetch(`${API}/reports/${queryName}`);
        const data = await res.json();
        if (!res.ok) {
            showMessage(data.message || 'Failed to load report', 'error');
            return;
        }
        
        document.getElementById('report-title').textContent = `Report: ${queryName.toUpperCase()}`;
        document.getElementById('report-results').style.display = 'block';
        
        const content = document.getElementById('report-content');
        
        // Special handling for salary-trends (has nested data)
        if (queryName === 'salary-trends' && data.data) {
            const { periods, increases, overall_avg_increase } = data.data;
            
            content.innerHTML = `
                <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 15px;">
                    <h4>Overall Average Salary Increase: ${overall_avg_increase}%</h4>
                </div>
                
                <h4>Period-to-Period Increases:</h4>
                <table>
                    <thead>
                        <tr>
                            <th>Period</th>
                            <th>From Avg</th>
                            <th>To Avg</th>
                            <th>Increase (€)</th>
                            <th>Increase (%)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${increases.map(inc => `
                            <tr>
                                <td>${inc.period}</td>
                                <td>€${inc.from_avg}</td>
                                <td>€${inc.to_avg}</td>
                                <td>€${inc.increase}</td>
                                <td>${inc.increase_percent}%</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
            return;
        }
        
        // Some reports return an object with { summary, details } (e.g. payroll-by-category)
        const payload = data.data;

        if (payload && (payload.summary || payload.details)) {
            const summary = payload.summary || [];
            const details = payload.details || [];

            let html = '';

            // Render summary only (hide details per user request)
            html += '<h4>Summary</h4>';
            if (summary.length === 0) {
                html += '<p>No summary data</p>';
                content.innerHTML = html;
                return;
            }

            const sKeys = Object.keys(summary[0]);
            const sTable = `<table><thead><tr>${sKeys.map(k => `<th>${k}</th>`).join('')}</tr></thead><tbody>` +
                summary.map(row => `<tr>${sKeys.map(k => `<td>${row[k] === null || row[k] === undefined ? '' : row[k]}</td>`).join('')}</tr>`).join('') +
                '</tbody></table>';

            content.innerHTML = `<div style="overflow:auto; max-width:100%;">${html + sTable}</div>`;
            return;
        }

        const results = Array.isArray(payload) ? payload : (payload ? [payload] : []);

        if (results.length === 0) {
            content.innerHTML = '<p>No data</p>';
            return;
        }

        const keys = Object.keys(results[0]);

        // Hide detailed payroll component columns for the payroll summary view
        let visibleKeys = keys;
        if (queryName === 'view_payroll_summary') {
            const hide = ['total_base_salary','total_years_increment','total_family_allowance','total_research_bonus','total_library_bonus'];
            visibleKeys = keys.filter(k => !hide.includes(k));
        }

        const table = `
            <table>
                <thead>
                    <tr>${visibleKeys.map(k => `<th>${k}</th>`).join('')}</tr>
                </thead>
                <tbody>
                    ${results.map(row => `
                        <tr>${visibleKeys.map(k => `<td>${row[k] === null || row[k] === undefined ? '' : row[k]}</td>`).join('')}</tr>
                    `).join('')}
                </tbody>
            </table>
        `;

        content.innerHTML = `<div style="overflow:auto; max-width:100%;">${table}</div>`;
    } catch (error) {
        showMessage('Failed to load report', 'error');
    }
}

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    loadDashboard();
});
