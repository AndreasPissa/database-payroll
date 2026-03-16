// ============================================
// Dashboard Routes
// ============================================

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');

// GET /api/dashboard/stats - Get dashboard statistics
router.get('/stats', async (req, res) => {
    try {
        // Get total employees
        const totalEmployees = await query(
            'SELECT COUNT(*) as count FROM Employee'
        );
        
        // Get permanent vs contract breakdown
        const employeeBreakdown = await query(
            `SELECT 
                type_of_contract,
                COUNT(*) as count
             FROM Employee
             GROUP BY type_of_contract`
        );
        
        // Get total departments
        const totalDepartments = await query(
            'SELECT COUNT(*) as count FROM Department'
        );
        
        // Get active contracts
        const activeContracts = await query(
            `SELECT COUNT(*) as count 
             FROM Contract 
             WHERE CURDATE() BETWEEN start_date AND end_date`
        );
        
        // Get contracts expiring soon (within 30 days)
        const expiringContracts = await query(
            `SELECT COUNT(*) as count 
             FROM Contract 
             WHERE CURDATE() BETWEEN start_date AND end_date
             AND DATEDIFF(end_date, CURDATE()) <= 30 
             AND DATEDIFF(end_date, CURDATE()) >= 0`
        );
        
        // Get current month payroll stats
        const currentMonth = new Date().getMonth() + 1;
        const currentYear = new Date().getFullYear();
        
        const monthlyPayroll = await query(
            `SELECT 
                COUNT(*) as record_count,
                SUM(total_amount) as total_amount,
                AVG(total_amount) as average_amount
             FROM PayrollRecord
             WHERE MONTH(date_paid) = ? AND YEAR(date_paid) = ?`,
            [currentMonth, currentYear]
        );
        
        // Get recent payroll summary
        const recentPayroll = await query(
            `SELECT 
                YEAR(date_paid) as payment_year,
                MONTH(date_paid) as payment_month,
                COUNT(*) as record_count,
                SUM(total_amount) as total_amount,
                AVG(total_amount) as average_amount
             FROM PayrollRecord
             GROUP BY YEAR(date_paid), MONTH(date_paid)
             ORDER BY payment_year DESC, payment_month DESC
             LIMIT 6`
        );
        
        // Get staff category breakdown
        const staffCategoryBreakdown = await query(
            `SELECT 
                staff_category,
                COUNT(*) as count,
                AVG(CASE 
                    WHEN e.type_of_contract = 'permanent' THEN sc.base_salary
                    WHEN e.type_of_contract = 'contract' THEN c.base_salary
                END) as average_salary
             FROM Employee e
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             LEFT JOIN Contract c ON e.employee_id = c.employee_id
             GROUP BY staff_category
             ORDER BY count DESC`
        );
        
        // Get department costs summary
        const departmentCosts = await query(
            `SELECT 
                d.department_name,
                COUNT(DISTINCT e.employee_id) AS employee_count,
                SUM(pr.total_amount) AS total_cost,
                AVG(pr.total_amount) AS average_salary
             FROM Department d
             LEFT JOIN Employee e ON d.department_id = e.department_id
             LEFT JOIN PayrollRecord pr ON e.employee_id = pr.employee_id
             GROUP BY d.department_id, d.department_name
             ORDER BY total_cost DESC
             LIMIT 10`
        );
        
        res.json({
            success: true,
            data: {
                summary: {
                    totalEmployees: totalEmployees[0]?.count || 0,
                    permanentEmployees: employeeBreakdown.find(e => e.type_of_contract === 'permanent')?.count || 0,
                    contractEmployees: employeeBreakdown.find(e => e.type_of_contract === 'contract')?.count || 0,
                    totalDepartments: totalDepartments[0]?.count || 0,
                    activeContracts: activeContracts[0]?.count || 0,
                    expiringContracts: expiringContracts[0]?.count || 0
                },
                payroll: {
                    currentMonth: {
                        month: currentMonth,
                        year: currentYear,
                        recordCount: monthlyPayroll[0]?.record_count || 0,
                        totalAmount: monthlyPayroll[0]?.total_amount || 0,
                        averageAmount: monthlyPayroll[0]?.average_amount || 0
                    },
                    recentPayroll
                },
                staffCategoryBreakdown,
                departmentCosts
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/dashboard/recent-payroll - Get recent payroll records
router.get('/recent-payroll', async (req, res) => {
    try {
        const { limit = 5 } = req.query;
        
        const recentPayroll = await query(
            `SELECT 
                DATE_FORMAT(pr.date_paid, '%M %Y') as month,
                YEAR(pr.date_paid) as year,
                MONTH(pr.date_paid) as month_num,
                COUNT(DISTINCT pr.employee_id) as employees,
                SUM(pr.total_amount) as total,
                'Paid' as status
             FROM PayrollRecord pr
             GROUP BY YEAR(pr.date_paid), MONTH(pr.date_paid)
             ORDER BY YEAR(pr.date_paid) DESC, MONTH(pr.date_paid) DESC
             LIMIT ?`,
            [parseInt(limit)]
        );
        
        res.json({
            success: true,
            count: recentPayroll.length,
            data: recentPayroll
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/dashboard/recent-hires - Get recently hired employees
router.get('/recent-hires', async (req, res) => {
    try {
        const { limit = 10 } = req.query;
        
        const recentHires = await query(
            `SELECT 
                e.employee_id,
                CONCAT(e.first_name, ' ', e.last_name) as full_name,
                e.hire_date,
                e.staff_category,
                e.type_of_contract,
                d.department_name,
                sc.base_salary
             FROM Employee e
             LEFT JOIN Department d ON e.department_id = d.department_id
             LEFT JOIN SalaryCategory sc ON e.category_id = sc.category_id
             ORDER BY e.hire_date DESC
             LIMIT ?`,
            [parseInt(limit)]
        );
        
        res.json({
            success: true,
            count: recentHires.length,
            data: recentHires
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET /api/dashboard/salary-distribution - Get salary distribution
router.get('/salary-distribution', async (req, res) => {
    try {
        const distribution = await query(
            `SELECT 
                CASE
                    WHEN sc.base_salary < 1000 THEN '< 1000'
                    WHEN sc.base_salary BETWEEN 1000 AND 2000 THEN '1000-2000'
                    WHEN sc.base_salary BETWEEN 2000 AND 3000 THEN '2000-3000'
                    WHEN sc.base_salary BETWEEN 3000 AND 4000 THEN '3000-4000'
                    WHEN sc.base_salary >= 4000 THEN '4000+'
                END as salary_range,
                COUNT(*) as employee_count
             FROM Employee e
             JOIN SalaryCategory sc ON e.category_id = sc.category_id
             WHERE 1=1
             GROUP BY salary_range
             ORDER BY 
                CASE salary_range
                    WHEN '< 1000' THEN 1
                    WHEN '1000-2000' THEN 2
                    WHEN '2000-3000' THEN 3
                    WHEN '3000-4000' THEN 4
                    WHEN '4000+' THEN 5
                END`
        );
        
        res.json({
            success: true,
            data: distribution
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
