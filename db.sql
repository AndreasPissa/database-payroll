-- --------------------------------------------------------
-- Host:                         127.0.0.1
-- Server version:               10.4.32-MariaDB - mariadb.org binary distribution
-- Server OS:                    Win64
-- HeidiSQL Version:             12.3.0.6589
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;


-- Dumping database structure for hy360_2025
CREATE DATABASE IF NOT EXISTS `hy360_2025` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;
USE `hy360_2025`;

-- Dumping structure for procedure hy360_2025.AddContractForEmployee
DELIMITER //
CREATE PROCEDURE `AddContractForEmployee`(
IN p_employee_id INT,
IN p_start_date DATE,
IN p_end_date DATE,
IN p_base_salary DECIMAL(10,2),
OUT p_contract_id INT,
OUT p_message VARCHAR(255)
)
BEGIN
-- procedure body (use the same code from your file)
DECLARE v_count INT DEFAULT 0;
DECLARE v_type ENUM('permanent','contract');
DECLARE EXIT HANDLER FOR SQLEXCEPTION
BEGIN
ROLLBACK;
SET p_message = 'Error: Database error occurred while adding contract';
SET p_contract_id = NULL;
END;
SELECT COUNT(*), type_of_contract INTO v_count, v_type FROM Employee WHERE employee_id = p_employee_id;
IF v_count = 0 THEN
SET p_message = 'Error: Employee not found';
SET p_contract_id = NULL;
ELSEIF v_type = 'permanent' THEN
SET p_message = 'Error: Permanent employees cannot be assigned contracts';
SET p_contract_id = NULL;
ELSEIF DAY(p_start_date) != 1 THEN
SET p_message = 'Error: Contract start date must be the first day of the month';
SET p_contract_id = NULL;
ELSEIF p_end_date <= p_start_date THEN
SET p_message = 'Error: Contract end date must be after start date';
SET p_contract_id = NULL;
ELSEIF p_base_salary <= 0 THEN
SET p_message = 'Error: Contract base salary must be positive';
SET p_contract_id = NULL;
ELSE
START TRANSACTION;
INSERT INTO Contract (employee_id, start_date, end_date, base_salary)
VALUES (p_employee_id, p_start_date, p_end_date, p_base_salary);
SET p_contract_id = LAST_INSERT_ID();
SET p_message = CONCAT('Success: Contract created with ID ', p_contract_id);
COMMIT;
END IF;
END//
DELIMITER ;

-- Dumping structure for procedure hy360_2025.CalculateDetailedSalary
DELIMITER //
CREATE PROCEDURE `CalculateDetailedSalary`(
    IN p_employee_id INT,
    IN p_calculation_date DATE,
    OUT p_base_amount DECIMAL(10,2),
    OUT p_years_increment DECIMAL(10,2),
    OUT p_family_allowance DECIMAL(10,2),
    OUT p_research_bonus DECIMAL(10,2),
    OUT p_library_bonus DECIMAL(10,2),
    OUT p_total_salary DECIMAL(10,2)
)
BEGIN
    DECLARE v_years_of_service INT DEFAULT 0;
    DECLARE v_increment_percentage DECIMAL(4,2) DEFAULT 0;
    DECLARE v_marital_status ENUM('single','married');
    DECLARE v_children_count INT DEFAULT 0;
    DECLARE v_staff_category ENUM('administrative','teaching');
    DECLARE v_type_of_contract ENUM('permanent','contract');
    DECLARE v_hire_date DATE;
    DECLARE v_allowance_count INT DEFAULT 0;
    
    -- Initialize outputs
    SET p_base_amount = 0;
    SET p_years_increment = 0;
    SET p_family_allowance = 0;
    SET p_research_bonus = 0;
    SET p_library_bonus = 0;
    SET p_total_salary = 0;
    
    -- Get employee data
    SELECT 
        e.marital_status, e.children_count, e.staff_category, 
        e.type_of_contract, e.hire_date,
        sc.base_salary, sc.yearly_increment_percentage,
        sc.research_bonus, sc.library_bonus
    INTO 
        v_marital_status, v_children_count, v_staff_category,
        v_type_of_contract, v_hire_date,
        p_base_amount, v_increment_percentage,
        p_research_bonus, p_library_bonus
    FROM Employee e
    JOIN SalaryCategory sc ON e.category_id = sc.category_id
    WHERE e.employee_id = p_employee_id;

    -- Prefer counting only minor children from Child table (age < 18 at calculation date)
    -- If Child table has no rows for this employee, v_children_count will be 0
    SELECT COUNT(*) INTO v_children_count
    FROM Child c
    WHERE c.employee_id = p_employee_id
      AND TIMESTAMPDIFF(YEAR, c.birth_date, p_calculation_date) < 18;
    
    -- For contract employees, get contract salary
    IF v_type_of_contract = 'contract' THEN
        SELECT base_salary INTO p_base_amount
        FROM Contract
        WHERE employee_id = p_employee_id
        AND p_calculation_date BETWEEN start_date AND end_date
        AND is_active = TRUE
        LIMIT 1;
    END IF;
    
    -- Calculate years of service
    SET v_years_of_service = TIMESTAMPDIFF(YEAR, v_hire_date, p_calculation_date);
    
    -- Calculate salary increment (only for permanent employees, after first year)
    IF v_type_of_contract = 'permanent' AND v_years_of_service > 0 THEN
        SET p_years_increment = p_base_amount * (v_increment_percentage / 100) * v_years_of_service;
    END IF;
    
    -- Calculate family allowance (5% per dependent for married employees)
    IF v_marital_status = 'married' THEN
        SET v_allowance_count = 1 + v_children_count;
        SET p_family_allowance = p_base_amount * 0.05 * v_allowance_count;
    END IF;
    
    -- Research bonus only for permanent teaching staff
    IF v_type_of_contract = 'permanent' AND v_staff_category = 'teaching' THEN
        SET p_research_bonus = p_research_bonus;
    ELSE
        SET p_research_bonus = 0;
    END IF;
    
    -- Library bonus only for contract teaching staff
    IF v_type_of_contract = 'contract' AND v_staff_category = 'teaching' THEN
        SET p_library_bonus = p_library_bonus;
    ELSE
        SET p_library_bonus = 0;
    END IF;
    
    -- Calculate total
    SET p_total_salary = p_base_amount + p_years_increment + p_family_allowance + p_research_bonus + p_library_bonus;
END//
DELIMITER ;

-- Dumping structure for function hy360_2025.CalculateEmployeeSalary
DELIMITER //
CREATE FUNCTION `CalculateEmployeeSalary`(p_employee_id INT,
    p_calculation_date DATE
) RETURNS decimal(10,2)
    READS SQL DATA
    DETERMINISTIC
BEGIN
    DECLARE v_base_salary DECIMAL(10,2) DEFAULT 0;
    DECLARE v_years_of_service INT DEFAULT 0;
    DECLARE v_increment_percentage DECIMAL(4,2) DEFAULT 0;
    DECLARE v_marital_status ENUM('single','married');
    DECLARE v_children_count INT DEFAULT 0;
    DECLARE v_staff_category ENUM('administrative','teaching');
    DECLARE v_type_of_contract ENUM('permanent','contract');
    DECLARE v_hire_date DATE;
    DECLARE v_research_bonus DECIMAL(10,2) DEFAULT 0;
    DECLARE v_library_bonus DECIMAL(10,2) DEFAULT 0;
    
    DECLARE v_salary_increment DECIMAL(10,2) DEFAULT 0;
    DECLARE v_family_allowance DECIMAL(10,2) DEFAULT 0;
    DECLARE v_total_salary DECIMAL(10,2) DEFAULT 0;
    DECLARE v_allowance_count INT DEFAULT 0;
    
    -- Get employee data
    SELECT 
        e.marital_status, e.children_count, e.staff_category, 
        e.type_of_contract, e.hire_date,
        sc.base_salary, sc.yearly_increment_percentage,
        sc.research_bonus, sc.library_bonus
    INTO 
        v_marital_status, v_children_count, v_staff_category,
        v_type_of_contract, v_hire_date,
        v_base_salary, v_increment_percentage,
        v_research_bonus, v_library_bonus
    FROM Employee e
    JOIN SalaryCategory sc ON e.category_id = sc.category_id
    WHERE e.employee_id = p_employee_id;

    -- Prefer counting only minor children from Child table (age < 18 at calculation date)
    SELECT COUNT(*) INTO v_children_count
    FROM Child c
    WHERE c.employee_id = p_employee_id
      AND TIMESTAMPDIFF(YEAR, c.birth_date, p_calculation_date) < 18;
    
    -- For contract employees, get contract salary
    IF v_type_of_contract = 'contract' THEN
        SELECT base_salary INTO v_base_salary
        FROM Contract
        WHERE employee_id = p_employee_id
        AND p_calculation_date BETWEEN start_date AND end_date
        AND is_active = TRUE
        LIMIT 1;
    END IF;
    
    -- Calculate years of service
    SET v_years_of_service = TIMESTAMPDIFF(YEAR, v_hire_date, p_calculation_date);
    
    -- Calculate salary increment (only for permanent employees, after first year)
    IF v_type_of_contract = 'permanent' AND v_years_of_service > 0 THEN
        SET v_salary_increment = v_base_salary * (v_increment_percentage / 100) * v_years_of_service;
    END IF;
    
    -- Calculate family allowance (5% per dependent for married employees)
    IF v_marital_status = 'married' THEN
        SET v_allowance_count = 1 + v_children_count;  -- spouse + children
        SET v_family_allowance = v_base_salary * 0.05 * v_allowance_count;
    END IF;
    
    -- Add research bonus for permanent teaching staff
    IF v_type_of_contract = 'permanent' AND v_staff_category = 'teaching' THEN
        SET v_research_bonus = v_research_bonus;
    ELSE
        SET v_research_bonus = 0;
    END IF;
    
    -- Add library bonus for contract teaching staff
    IF v_type_of_contract = 'contract' AND v_staff_category = 'teaching' THEN
        SET v_library_bonus = v_library_bonus;
    ELSE
        SET v_library_bonus = 0;
    END IF;
    
    -- Calculate total
    SET v_total_salary = v_base_salary + v_salary_increment + v_family_allowance + v_research_bonus + v_library_bonus;
    
    RETURN v_total_salary;
END//
DELIMITER ;

-- Dumping structure for table hy360_2025.child
CREATE TABLE IF NOT EXISTS `child` (
  `child_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(11) NOT NULL,
  `first_name` varchar(50) DEFAULT NULL,
  `last_name` varchar(50) DEFAULT NULL,
  `birth_date` date NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`child_id`),
  KEY `idx_child_employee` (`employee_id`),
  KEY `idx_child_birthdate` (`birth_date`),
  CONSTRAINT `child_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employee` (`employee_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=29 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.child: ~21 rows (approximately)
INSERT INTO `child` (`child_id`, `employee_id`, `first_name`, `last_name`, `birth_date`, `created_at`) VALUES
	(3, 1, 'Child1_of_1', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(4, 1, 'Child2_of_1', 'Dummy', '2006-01-16', '2026-01-16 10:48:03'),
	(5, 2, 'Child1_of_2', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(6, 4, 'Child1_of_4', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(7, 4, 'Child2_of_4', 'Dummy', '2006-01-16', '2026-01-16 10:48:03'),
	(8, 4, 'Child3_of_4', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(9, 6, 'Child1_of_6', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(10, 7, 'Child1_of_7', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(11, 7, 'Child2_of_7', 'Dummy', '2006-01-16', '2026-01-16 10:48:03'),
	(12, 8, 'Child1_of_8', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(13, 10, 'Child1_of_10', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(14, 10, 'Child2_of_10', 'Dummy', '2006-01-16', '2026-01-16 10:48:03'),
	(15, 11, 'Child1_of_11', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(16, 11, 'Child2_of_11', 'Dummy', '2006-01-16', '2026-01-16 10:48:03'),
	(17, 11, 'Child3_of_11', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(18, 13, 'Child1_of_13', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(20, 17, 'Child1_of_17', 'Dummy', '2018-01-16', '2026-01-16 10:48:03'),
	(21, 17, 'Child2_of_17', 'Dummy', '2006-01-16', '2026-01-16 10:48:03'),
	(24, 24, 'GEORGIOS', 'FRAGKESKOU', '2026-01-20', '2026-01-16 11:27:05'),
	(25, 24, 'Child1_of_24', 'Dummy', '2018-01-15', '2026-01-16 11:27:05'),
	(26, 24, 'Child2_of_24', 'Dummy', '2006-01-15', '2026-01-16 11:27:05'),
	(27, 15, 'Child1_of_15', 'Dummy', '2018-01-15', '2026-01-16 11:29:18'),
	(28, 15, 'Dimitris', 'Panagi', '2026-01-13', '2026-01-16 11:29:18');

-- Dumping structure for table hy360_2025.contract
CREATE TABLE IF NOT EXISTS `contract` (
  `contract_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(11) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `base_salary` decimal(10,2) NOT NULL CHECK (`base_salary` > 0),
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`contract_id`),
  KEY `idx_employee` (`employee_id`),
  KEY `idx_contract_dates` (`start_date`,`end_date`),
  KEY `idx_active_contracts` (`is_active`),
  CONSTRAINT `contract_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employee` (`employee_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `CONSTRAINT_1` CHECK (`end_date` > `start_date`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.contract: ~5 rows (approximately)
INSERT INTO `contract` (`contract_id`, `employee_id`, `start_date`, `end_date`, `base_salary`, `is_active`, `created_at`, `updated_at`) VALUES
	(1, 14, '2024-01-01', '2024-12-31', 1100.00, 1, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(2, 15, '2024-03-01', '2025-02-28', 1150.00, 1, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(3, 16, '2024-09-01', '2025-06-30', 1800.00, 1, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(4, 17, '2024-09-01', '2025-06-30', 1750.00, 1, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(5, 18, '2024-09-01', '2025-06-30', 1700.00, 1, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(6, 18, '2026-01-01', '2026-01-31', 1739.00, 1, '2026-01-16 11:18:07', '2026-01-16 11:18:07');

-- Dumping structure for table hy360_2025.department
CREATE TABLE IF NOT EXISTS `department` (
  `department_id` int(11) NOT NULL AUTO_INCREMENT,
  `department_name` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`department_id`),
  UNIQUE KEY `department_name` (`department_name`),
  KEY `idx_dept_name` (`department_name`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.department: ~10 rows (approximately)
INSERT INTO `department` (`department_id`, `department_name`, `created_at`) VALUES
	(1, 'Computer Science', '2025-12-08 10:01:34'),
	(2, 'Μαθηματικών & Εφαρμοσμένων Μαθηματικών', '2025-12-08 10:01:34'),
	(3, 'Φυσικής', '2025-12-08 10:01:34'),
	(4, 'Χημείας', '2025-12-08 10:01:34'),
	(5, 'Βιολογίας', '2025-12-08 10:01:34'),
	(6, 'Ιατρικής', '2025-12-08 10:01:34'),
	(7, 'Φιλολογία', '2025-12-08 10:01:34'),
	(8, 'Φιλοσοφία', '2025-12-08 10:01:34'),
	(9, 'Κοινωνιολογία', '2025-12-08 10:01:34'),
	(10, 'Πολιτική Επιστήμη', '2025-12-08 10:01:34');

-- Dumping structure for table hy360_2025.employee
CREATE TABLE IF NOT EXISTS `employee` (
  `employee_id` int(11) NOT NULL AUTO_INCREMENT,
  `first_name` varchar(50) NOT NULL,
  `last_name` varchar(50) NOT NULL,
  `marital_status` enum('single','married') NOT NULL DEFAULT 'single',
  `children_count` int(11) DEFAULT 0 CHECK (`children_count` >= 0),
  `hire_date` date NOT NULL,
  `type_of_contract` enum('permanent','contract') NOT NULL,
  `staff_category` enum('administrative','teaching') NOT NULL,
  `address` varchar(200) DEFAULT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `bank_account` varchar(40) NOT NULL,
  `bank_name` varchar(50) NOT NULL,
  `department_id` int(11) NOT NULL,
  `category_id` int(11) NOT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `termination_date` date DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`employee_id`),
  KEY `idx_employee_name` (`last_name`,`first_name`),
  KEY `idx_hire_date` (`hire_date`),
  KEY `idx_staff_category` (`staff_category`),
  KEY `idx_type_contract` (`type_of_contract`),
  KEY `idx_is_active` (`is_active`),
  KEY `idx_department` (`department_id`),
  KEY `idx_category` (`category_id`),
  CONSTRAINT `employee_ibfk_1` FOREIGN KEY (`department_id`) REFERENCES `department` (`department_id`) ON UPDATE CASCADE,
  CONSTRAINT `employee_ibfk_2` FOREIGN KEY (`category_id`) REFERENCES `salarycategory` (`category_id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=25 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.employee: ~20 rows (approximately)
INSERT INTO `employee` (`employee_id`, `first_name`, `last_name`, `marital_status`, `children_count`, `hire_date`, `type_of_contract`, `staff_category`, `address`, `phone`, `bank_account`, `bank_name`, `department_id`, `category_id`, `is_active`, `termination_date`, `created_at`, `updated_at`) VALUES
	(1, 'Maria', 'Papadopoulou', 'married', 2, '2015-01-01', 'permanent', 'administrative', 'Knossos Avenue 45, Heraklion', '2810-123456', 'GR1234567890123456789012345', 'Alpha Bank', 6, 2, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(2, 'Nikos', 'Georgiadis', 'married', 1, '2018-09-01', 'permanent', 'administrative', 'Minotos Street 12, Heraklion', '2810-234567', 'GR2345678901234567890123456', 'Eurobank', 6, 1, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(3, 'Eleni', 'Dimitriou', 'single', 0, '2020-03-01', 'permanent', 'administrative', 'Daedalou 23, Heraklion', '2810-345678', 'GR3456789012345678901234567', 'Piraeus Bank', 7, 1, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(4, 'Konstantinos', 'Ioannou', 'married', 3, '2010-06-01', 'permanent', 'administrative', 'Evans Street 67, Heraklion', '2810-456789', 'GR4567890123456789012345678', 'National Bank', 7, 3, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(5, 'Andreas', 'Nikolaou', 'single', 0, '2021-01-01', 'permanent', 'administrative', 'Plateia Eleftherias 8, Heraklion', '2810-567890', 'GR5678901234567890123456789', 'Alpha Bank', 8, 1, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(6, 'Sofia', 'Constantinidou', 'married', 1, '2012-11-01', 'permanent', 'administrative', 'Korai Street 34, Heraklion', '2810-678901', 'GR6789012345678901234567890', 'Eurobank', 9, 2, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(7, 'Georgios', 'Papadakis', 'married', 2, '2008-09-01', 'permanent', 'teaching', 'Papandreou Avenue 156, Heraklion', '2810-789012', 'GR7890123456789012345678901', 'Piraeus Bank', 1, 7, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(8, 'Dimitra', 'Vasilaki', 'married', 1, '2013-09-01', 'permanent', 'teaching', 'Ikarou Street 45, Heraklion', '2810-890123', 'GR8901234567890123456789012', 'National Bank', 1, 6, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(9, 'Michalis', 'Antoniou', 'single', 0, '2019-09-01', 'permanent', 'teaching', 'Knossos Park 23, Heraklion', '2810-901234', 'GR9012345678901234567890123', 'Alpha Bank', 1, 5, 0, '2025-12-31', '2025-12-08 10:01:34', '2025-12-08 11:56:22'),
	(10, 'Katerina', 'Makridaki', 'married', 2, '2005-09-01', 'permanent', 'teaching', 'Aristotelous 78, Heraklion', '2810-012345', 'GR0123456789012345678901234', 'Eurobank', 2, 7, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(11, 'Ioannis', 'Stavrakis', 'married', 3, '2010-09-01', 'permanent', 'teaching', 'Dikeosinis Street 12, Heraklion', '2810-112345', 'GR1123456789012345678901234', 'Piraeus Bank', 2, 6, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(12, 'Anna', 'Tsiraki', 'single', 0, '2017-09-01', 'permanent', 'teaching', 'Solomou Avenue 90, Heraklion', '2810-212345', 'GR2123456789012345678901234', 'National Bank', 3, 5, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(13, 'Petros', 'Manioudakis', 'married', 1, '2014-09-01', 'permanent', 'teaching', 'Kornarou Street 56, Heraklion', '2810-312345', 'GR3123456789012345678901234', 'Alpha Bank', 4, 6, 0, '2025-12-31', '2025-12-08 10:01:34', '2026-01-16 11:40:15'),
	(14, 'Dimitris', 'Koutsoukis', 'single', 0, '2024-01-01', 'contract', 'administrative', 'Chandakos Street 34, Heraklion', '2810-412345', 'GR4123456789012345678901234', 'Eurobank', 10, 8, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(15, 'Christina', 'Vlakas', 'married', 2, '2024-02-29', 'contract', 'administrative', 'Beaufort Street 23, Heraklion', '2810-512345', 'GR5123456789012345678901234', 'Piraeus Bank', 9, 8, 1, NULL, '2025-12-08 10:01:34', '2026-01-16 11:29:18'),
	(16, 'Alexandros', 'Markopoulos', 'single', 0, '2024-09-01', 'contract', 'teaching', 'Dedalou Avenue 67, Heraklion', '2810-612345', 'GR6123456789012345678901234', 'National Bank', 1, 9, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(17, 'Vasiliki', 'Koutsaki', 'married', 2, '2024-09-01', 'contract', 'teaching', 'Plastira Street 89, Heraklion', '2810-712345', 'GR7123456789012345678901234', 'Alpha Bank', 2, 9, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(18, 'Manolis', 'Fragkiadakis', 'single', 0, '2024-09-01', 'contract', 'teaching', 'Eleftherias Square 12, Heraklion', '2810-812345', 'GR8123456789012345678901234', 'Eurobank', 5, 9, 1, NULL, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(19, 'Test', 'Employee', 'single', 0, '2025-01-01', 'permanent', 'administrative', 'Test Address', '2810-999999', 'GR9999999999999999999999999', 'Test Bank', 1, 1, 1, NULL, '2025-12-08 10:05:10', '2025-12-08 10:05:10'),
	(24, 'Constantinos', 'Fragkesk', 'single', 3, '2025-11-30', 'permanent', 'administrative', 'Gavaladon 10', '6984353535', 'GRqqe6qe62362362663236', 'Cyprus ', 2, 1, 1, NULL, '2026-01-16 10:36:49', '2026-01-16 11:27:05');

-- Dumping structure for procedure hy360_2025.GenerateMonthlyPayroll
DELIMITER //
CREATE PROCEDURE `GenerateMonthlyPayroll`(
    IN p_payment_year INT,
    IN p_payment_month INT,
    OUT p_total_employees INT,
    OUT p_total_amount DECIMAL(10,2),
    OUT p_message VARCHAR(255)
)
BEGIN
    DECLARE v_employee_id INT;
    DECLARE v_total_salary DECIMAL(10,2);
    DECLARE v_base_amount DECIMAL(10,2);
    DECLARE v_years_increment DECIMAL(10,2);
    DECLARE v_family_allowance DECIMAL(10,2);
    DECLARE v_research_bonus DECIMAL(10,2);
    DECLARE v_library_bonus DECIMAL(10,2);
    DECLARE v_payment_date DATE;
    DECLARE v_calculation_date DATE;
    DECLARE v_done INT DEFAULT FALSE;
    DECLARE v_payroll_id INT;
    DECLARE v_bank_account VARCHAR(50);
    DECLARE v_payment_ref VARCHAR(100);

    -- Cursor for all employees that should be paid: active OR terminated on payment date
    DECLARE employee_cursor CURSOR FOR 
        SELECT employee_id FROM Employee WHERE is_active = TRUE OR termination_date = v_payment_date;

    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = TRUE;

    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Database error occurred during payroll generation';
        SET p_total_employees = 0;
        SET p_total_amount = 0;
    END;

    -- Set payment date to last day of month
    SET v_payment_date = LAST_DAY(CONCAT(p_payment_year, '-', LPAD(p_payment_month, 2, '0'), '-01'));
    SET v_calculation_date = v_payment_date;

    SET p_total_employees = 0;
    SET p_total_amount = 0;

    START TRANSACTION;

    OPEN employee_cursor;

    read_loop: LOOP
        FETCH employee_cursor INTO v_employee_id;
        IF v_done THEN
            LEAVE read_loop;
        END IF;

        -- Calculate detailed salary breakdown
        CALL CalculateDetailedSalary(v_employee_id, v_calculation_date, 
            v_base_amount, v_years_increment, v_family_allowance, 
            v_research_bonus, v_library_bonus, v_total_salary);

        -- Insert or update payroll record
        INSERT INTO PayrollRecord (
            employee_id, date_paid, base_amount, years_increment,
            family_allowance, research_bonus, library_bonus,
            total_amount, payment_month, payment_year
        ) VALUES (
            v_employee_id, v_payment_date, v_base_amount, v_years_increment,
            v_family_allowance, v_research_bonus, v_library_bonus,
            v_total_salary, p_payment_month, p_payment_year
        )
        ON DUPLICATE KEY UPDATE
            base_amount = v_base_amount,
            years_increment = v_years_increment,
            family_allowance = v_family_allowance,
            research_bonus = v_research_bonus,
            library_bonus = v_library_bonus,
            total_amount = v_total_salary;

        -- get bank account for transaction
        SELECT bank_account INTO v_bank_account FROM Employee WHERE employee_id = v_employee_id;

        -- find payroll_id just created/updated
        SELECT payroll_id INTO v_payroll_id FROM PayrollRecord 
        WHERE employee_id = v_employee_id AND payment_year = p_payment_year AND payment_month = p_payment_month 
        LIMIT 1;

        -- create payment transaction record (simulated deposit)
        SET v_payment_ref = CONCAT('TRX', UNIX_TIMESTAMP(), '_', v_employee_id);
        INSERT INTO PaymentTransaction (employee_id, payroll_id, amount, bank_account, status, payment_reference)
        VALUES (v_employee_id, v_payroll_id, v_total_salary, v_bank_account, 'completed', v_payment_ref);

        -- mark payroll record as paid
        UPDATE PayrollRecord SET paid = TRUE, paid_at = NOW(), payment_reference = v_payment_ref
        WHERE payroll_id = v_payroll_id;

        SET p_total_employees = p_total_employees + 1;
        SET p_total_amount = p_total_amount + v_total_salary;
    END LOOP;

    CLOSE employee_cursor;

    SET p_message = CONCAT('Success: Payroll generated for ', p_total_employees, ' employees. Total: €', ROUND(p_total_amount, 2));

    COMMIT;
END//
DELIMITER ;

-- Dumping structure for procedure hy360_2025.HirePermanentEmployee
DELIMITER //
CREATE PROCEDURE `HirePermanentEmployee`(
    IN p_first_name VARCHAR(50),
    IN p_last_name VARCHAR(50),
    IN p_marital_status ENUM('single','married'),
    IN p_children_count INT,
    IN p_hire_date DATE,
    IN p_staff_category ENUM('administrative','teaching'),
    IN p_address VARCHAR(200),
    IN p_phone VARCHAR(20),
    IN p_bank_account VARCHAR(40),
    IN p_bank_name VARCHAR(50),
    IN p_department_id INT,
    IN p_category_id INT,
    OUT p_employee_id INT,
    OUT p_message VARCHAR(255)
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Database error occurred during employee hiring';
        SET p_employee_id = NULL;
    END;
    
    -- Validate hire_date is first day of month
    IF DAY(p_hire_date) != 1 THEN
        SET p_message = 'Error: Hire date must be the first day of the month';
        SET p_employee_id = NULL;
    ELSE
        START TRANSACTION;
        
        INSERT INTO Employee (
            first_name, last_name, marital_status, children_count,
            hire_date, type_of_contract, staff_category, address,
            phone, bank_account, bank_name, department_id, category_id
        ) VALUES (
            p_first_name, p_last_name, p_marital_status, p_children_count,
            p_hire_date, 'permanent', p_staff_category, p_address,
            p_phone, p_bank_account, p_bank_name, p_department_id, p_category_id
        );
        
        SET p_employee_id = LAST_INSERT_ID();
        SET p_message = CONCAT('Success: Permanent employee hired with ID ', p_employee_id);
        
        COMMIT;
    END IF;
END//
DELIMITER ;

-- Dumping structure for table hy360_2025.paymenttransaction
CREATE TABLE IF NOT EXISTS `paymenttransaction` (
  `transaction_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(11) NOT NULL,
  `payroll_id` int(11) DEFAULT NULL,
  `amount` decimal(10,2) NOT NULL,
  `bank_account` varchar(50) NOT NULL,
  `status` enum('pending','completed','failed') DEFAULT 'completed',
  `payment_reference` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`transaction_id`),
  KEY `idx_pt_employee` (`employee_id`),
  KEY `idx_pt_payroll` (`payroll_id`),
  CONSTRAINT `fk_pt_employee` FOREIGN KEY (`employee_id`) REFERENCES `employee` (`employee_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_pt_payroll` FOREIGN KEY (`payroll_id`) REFERENCES `payrollrecord` (`payroll_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.paymenttransaction: ~0 rows (approximately)

-- Dumping structure for table hy360_2025.payrollrecord
CREATE TABLE IF NOT EXISTS `payrollrecord` (
  `payroll_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(11) NOT NULL,
  `date_paid` date NOT NULL,
  `base_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `years_increment` decimal(10,2) NOT NULL DEFAULT 0.00,
  `family_allowance` decimal(10,2) NOT NULL DEFAULT 0.00,
  `research_bonus` decimal(10,2) NOT NULL DEFAULT 0.00,
  `library_bonus` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_amount` decimal(10,2) NOT NULL CHECK (`total_amount` >= 0),
  `payment_month` int(11) NOT NULL CHECK (`payment_month` between 1 and 12),
  `payment_year` int(11) NOT NULL CHECK (`payment_year` >= 2024),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `paid` tinyint(1) DEFAULT 0,
  `paid_at` datetime DEFAULT NULL,
  `payment_reference` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`payroll_id`),
  UNIQUE KEY `unique_employee_month` (`employee_id`,`payment_year`,`payment_month`),
  KEY `idx_employee_payroll` (`employee_id`),
  KEY `idx_date_paid` (`date_paid`),
  KEY `idx_payment_period` (`payment_year`,`payment_month`),
  CONSTRAINT `payrollrecord_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employee` (`employee_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=218 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.payrollrecord: ~35 rows (approximately)
INSERT INTO `payrollrecord` (`payroll_id`, `employee_id`, `date_paid`, `base_amount`, `years_increment`, `family_allowance`, `research_bonus`, `library_bonus`, `total_amount`, `payment_month`, `payment_year`, `created_at`, `paid`, `paid_at`, `payment_reference`) VALUES
	(183, 1, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 4950.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(184, 2, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2818.75, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(185, 3, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2187.50, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(186, 4, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 9343.75, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(187, 5, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2000.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(188, 6, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 5841.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(189, 7, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 19172.50, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(190, 8, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 11980.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(191, 9, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 6120.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(192, 10, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 21400.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(193, 11, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 14281.25, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(194, 12, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 6960.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(195, 13, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 11402.50, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(196, 19, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1250.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(197, 24, '2025-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1250.00, 12, 2025, '2026-01-16 11:41:45', 0, NULL, NULL),
	(198, 1, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 4653.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(199, 2, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2612.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(200, 3, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2000.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(201, 4, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 8912.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(202, 5, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1812.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(203, 6, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 5544.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(204, 14, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1100.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(205, 15, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1322.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(206, 19, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1250.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(207, 24, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 1250.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(208, 7, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 18430.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(209, 8, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 11402.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(210, 9, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 5700.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(211, 10, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 20657.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(212, 11, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 13677.50, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(213, 12, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 6540.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(214, 13, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 10825.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(215, 16, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2100.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(216, 17, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2225.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL),
	(217, 18, '2024-12-31', 0.00, 0.00, 0.00, 0.00, 0.00, 2000.00, 12, 2024, '2026-01-16 11:43:26', 0, NULL, NULL);

-- Dumping structure for procedure hy360_2025.RegisterContractEmployee
DELIMITER //
CREATE PROCEDURE `RegisterContractEmployee`(
    IN p_first_name VARCHAR(50),
    IN p_last_name VARCHAR(50),
    IN p_marital_status ENUM('single','married'),
    IN p_children_count INT,
    IN p_hire_date DATE,
    IN p_staff_category ENUM('administrative','teaching'),
    IN p_address VARCHAR(200),
    IN p_phone VARCHAR(20),
    IN p_bank_account VARCHAR(40),
    IN p_bank_name VARCHAR(50),
    IN p_department_id INT,
    IN p_category_id INT,
    IN p_start_date DATE,
    IN p_end_date DATE,
    IN p_base_salary DECIMAL(10,2),
    OUT p_employee_id INT,
    OUT p_contract_id INT,
    OUT p_message VARCHAR(255)
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Database error occurred during contract registration';
        SET p_employee_id = NULL;
        SET p_contract_id = NULL;
    END;
    
    -- Validate start_date is first day of month
    IF DAY(p_start_date) != 1 THEN
        SET p_message = 'Error: Contract start date must be the first day of the month';
        SET p_employee_id = NULL;
        SET p_contract_id = NULL;
    ELSEIF p_end_date <= p_start_date THEN
        SET p_message = 'Error: Contract end date must be after start date';
        SET p_employee_id = NULL;
        SET p_contract_id = NULL;
    ELSE
        START TRANSACTION;
        
        -- Create employee record
        INSERT INTO Employee (
            first_name, last_name, marital_status, children_count,
            hire_date, type_of_contract, staff_category, address,
            phone, bank_account, bank_name, department_id, category_id
        ) VALUES (
            p_first_name, p_last_name, p_marital_status, p_children_count,
            p_hire_date, 'contract', p_staff_category, p_address,
            p_phone, p_bank_account, p_bank_name, p_department_id, p_category_id
        );
        
        SET p_employee_id = LAST_INSERT_ID();
        
        -- Create contract record
        INSERT INTO Contract (
            employee_id, start_date, end_date, base_salary
        ) VALUES (
            p_employee_id, p_start_date, p_end_date, p_base_salary
        );
        
        SET p_contract_id = LAST_INSERT_ID();
        SET p_message = CONCAT('Success: Contract employee registered with ID ', p_employee_id, ' and contract ID ', p_contract_id);
        
        COMMIT;
    END IF;
END//
DELIMITER ;

-- Dumping structure for table hy360_2025.salarycategory
CREATE TABLE IF NOT EXISTS `salarycategory` (
  `category_id` int(11) NOT NULL AUTO_INCREMENT,
  `category_name` varchar(60) NOT NULL,
  `base_salary` decimal(10,2) NOT NULL CHECK (`base_salary` > 0),
  `yearly_increment_percentage` decimal(4,2) NOT NULL DEFAULT 15.00 CHECK (`yearly_increment_percentage` >= 0),
  `research_bonus` decimal(10,2) DEFAULT 0.00 CHECK (`research_bonus` >= 0),
  `library_bonus` decimal(10,2) DEFAULT 0.00 CHECK (`library_bonus` >= 0),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `category_name` (`category_name`),
  KEY `idx_category_name` (`category_name`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.salarycategory: ~9 rows (approximately)
INSERT INTO `salarycategory` (`category_id`, `category_name`, `base_salary`, `yearly_increment_percentage`, `research_bonus`, `library_bonus`, `created_at`, `updated_at`) VALUES
	(1, 'Administrative - Junior', 1250.00, 15.00, 0.00, 0.00, '2025-12-08 10:01:34', '2025-12-08 11:38:38'),
	(2, 'Administrative - Senior', 1800.00, 15.00, 0.00, 0.00, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(3, 'Administrative - Manager', 2500.00, 15.00, 0.00, 0.00, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(4, 'Teaching - Lecturer', 2200.00, 15.00, 500.00, 300.00, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(5, 'Teaching - Assistant Professor', 2800.00, 15.00, 800.00, 400.00, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(6, 'Teaching - Associate Professor', 3500.00, 15.00, 1200.00, 500.00, '2025-12-08 10:01:34', '2025-12-08 10:01:34'),
	(7, 'Teaching - Full Professor', 4500.00, 15.00, 1600.00, 700.00, '2025-12-08 10:01:34', '2025-12-08 12:06:39'),
	(8, 'Contract - Administrative', 1100.00, 0.00, 50.00, 12.00, '2025-12-08 10:01:34', '2026-01-16 11:31:01'),
	(9, 'Contract - Teaching', 1500.00, 0.00, 0.00, 300.00, '2025-12-08 10:01:34', '2025-12-08 10:01:34');

-- Dumping structure for table hy360_2025.salaryhistory
CREATE TABLE IF NOT EXISTS `salaryhistory` (
  `history_id` int(11) NOT NULL AUTO_INCREMENT,
  `category_id` int(11) NOT NULL,
  `change_date` timestamp NOT NULL DEFAULT current_timestamp(),
  `old_base_salary` decimal(10,2) DEFAULT NULL,
  `new_base_salary` decimal(10,2) DEFAULT NULL,
  `old_research_bonus` decimal(10,2) DEFAULT NULL,
  `new_research_bonus` decimal(10,2) DEFAULT NULL,
  `old_library_bonus` decimal(10,2) DEFAULT NULL,
  `new_library_bonus` decimal(10,2) DEFAULT NULL,
  `changed_by` varchar(100) DEFAULT NULL,
  `reason` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`history_id`),
  KEY `idx_category_history` (`category_id`),
  KEY `idx_change_date` (`change_date`),
  CONSTRAINT `salaryhistory_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `salarycategory` (`category_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dumping data for table hy360_2025.salaryhistory: ~0 rows (approximately)

-- Dumping structure for procedure hy360_2025.TerminateEmployee
DELIMITER //
CREATE PROCEDURE `TerminateEmployee`(
    IN p_employee_id INT,
    IN p_termination_date DATE,
    OUT p_message VARCHAR(255)
)
BEGIN
    DECLARE v_count INT;
    DECLARE v_last_day DATE;
    
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Database error occurred during employee termination';
    END;
    
    -- Calculate last day of month
    SET v_last_day = LAST_DAY(p_termination_date);
    
    -- Validate termination_date is last day of month
    IF p_termination_date != v_last_day THEN
        SET p_message = 'Error: Termination date must be the last day of the month';
    ELSE
        -- Check if employee exists and is active
        SELECT COUNT(*) INTO v_count FROM Employee 
        WHERE employee_id = p_employee_id AND is_active = 1;
        
        IF v_count = 0 THEN
            SET p_message = 'Error: Employee not found or already terminated';
        ELSE
            START TRANSACTION;
            
            -- Update employee status
            UPDATE Employee
            SET is_active = 0,
                termination_date = p_termination_date
            WHERE employee_id = p_employee_id;
            
            -- Deactivate any active contracts
            UPDATE Contract
            SET is_active = 0
            WHERE employee_id = p_employee_id AND is_active = 1;
            
            SET p_message = CONCAT('Success: Employee ', p_employee_id, ' terminated on ', p_termination_date);
            
            COMMIT;
        END IF;
    END IF;
END//
DELIMITER ;

-- Dumping structure for procedure hy360_2025.UpdateEmployeeDetails
DELIMITER //
CREATE PROCEDURE `UpdateEmployeeDetails`(
    IN p_employee_id INT,
    IN p_first_name VARCHAR(50),
    IN p_last_name VARCHAR(50),
    IN p_marital_status ENUM('single','married'),
    IN p_children_count INT,
    IN p_address VARCHAR(200),
    IN p_phone VARCHAR(20),
    IN p_bank_account VARCHAR(40),
    IN p_bank_name VARCHAR(50),
    IN p_department_id INT,
    OUT p_message VARCHAR(255)
)
BEGIN
    DECLARE v_count INT;
    
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Database error occurred during employee update';
    END;
    
    -- Check if employee exists
    SELECT COUNT(*) INTO v_count FROM Employee WHERE employee_id = p_employee_id;
    
    IF v_count = 0 THEN
        SET p_message = 'Error: Employee not found';
    ELSE
        START TRANSACTION;
        
        UPDATE Employee
        SET 
            first_name = p_first_name,
            last_name = p_last_name,
            marital_status = p_marital_status,
            children_count = p_children_count,
            address = p_address,
            phone = p_phone,
            bank_account = p_bank_account,
            bank_name = p_bank_name,
            department_id = p_department_id
        WHERE employee_id = p_employee_id;
        
        SET p_message = CONCAT('Success: Employee ', p_employee_id, ' updated successfully');
        
        COMMIT;
    END IF;
END//
DELIMITER ;

-- Dumping structure for procedure hy360_2025.UpdateSalariesAndBonuses
DELIMITER //
CREATE PROCEDURE `UpdateSalariesAndBonuses`(
    IN p_category_id INT,
    IN p_new_base_salary DECIMAL(10,2),
    IN p_new_research_bonus DECIMAL(10,2),
    IN p_new_library_bonus DECIMAL(10,2),
    IN p_changed_by VARCHAR(100),
    IN p_reason VARCHAR(255),
    OUT p_message VARCHAR(255)
)
BEGIN
    DECLARE v_old_base_salary DECIMAL(10,2);
    DECLARE v_old_research_bonus DECIMAL(10,2);
    DECLARE v_old_library_bonus DECIMAL(10,2);
    DECLARE v_count INT;
    
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_message = 'Error: Database error occurred during salary update';
    END;
    
    -- Check if category exists
    SELECT COUNT(*) INTO v_count FROM SalaryCategory WHERE category_id = p_category_id;
    
    IF v_count = 0 THEN
        SET p_message = 'Error: Salary category not found';
    ELSE
        -- Get current values
        SELECT base_salary, research_bonus, library_bonus
        INTO v_old_base_salary, v_old_research_bonus, v_old_library_bonus
        FROM SalaryCategory
        WHERE category_id = p_category_id;
        
        -- Validate no reduction
        IF (p_new_base_salary IS NOT NULL AND p_new_base_salary < v_old_base_salary) OR
           (p_new_research_bonus IS NOT NULL AND p_new_research_bonus < v_old_research_bonus) OR
           (p_new_library_bonus IS NOT NULL AND p_new_library_bonus < v_old_library_bonus) THEN
            SET p_message = 'Error: Salary and bonus reduction is not allowed';
        ELSE
            START TRANSACTION;
            
            -- Update salary category
            UPDATE SalaryCategory
            SET 
                base_salary = COALESCE(p_new_base_salary, base_salary),
                research_bonus = COALESCE(p_new_research_bonus, research_bonus),
                library_bonus = COALESCE(p_new_library_bonus, library_bonus)
            WHERE category_id = p_category_id;
            
            -- Insert into history
            INSERT INTO SalaryHistory (
                category_id, old_base_salary, new_base_salary,
                old_research_bonus, new_research_bonus,
                old_library_bonus, new_library_bonus,
                changed_by, reason
            ) VALUES (
                p_category_id, v_old_base_salary, COALESCE(p_new_base_salary, v_old_base_salary),
                v_old_research_bonus, COALESCE(p_new_research_bonus, v_old_research_bonus),
                v_old_library_bonus, COALESCE(p_new_library_bonus, v_old_library_bonus),
                p_changed_by, p_reason
            );
            
            SET p_message = CONCAT('Success: Salary category ', p_category_id, ' updated successfully');
            
            COMMIT;
        END IF;
    END IF;
END//
DELIMITER ;

-- Dumping structure for view hy360_2025.vw_active_contracts
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `vw_active_contracts` (
	`contract_id` INT(11) NOT NULL,
	`employee_id` INT(11) NOT NULL,
	`employee_name` VARCHAR(101) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`staff_category` ENUM('administrative','teaching') NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`department_name` VARCHAR(100) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`start_date` DATE NOT NULL,
	`end_date` DATE NOT NULL,
	`days_until_expiration` INT(7) NULL,
	`contract_status` VARCHAR(20) NULL COLLATE 'utf8mb4_general_ci',
	`base_salary` DECIMAL(10,2) NOT NULL,
	`contract_duration_months` BIGINT(21) NULL,
	`total_contract_value` DECIMAL(30,2) NULL,
	`phone` VARCHAR(20) NULL COLLATE 'utf8mb4_unicode_ci',
	`bank_account` VARCHAR(40) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`bank_name` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci'
) ENGINE=MyISAM;

-- Dumping structure for view hy360_2025.vw_department_costs
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `vw_department_costs` (
	`department_id` INT(11) NOT NULL,
	`department_name` VARCHAR(100) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`payment_year` INT(11) NULL,
	`payment_month` INT(11) NULL,
	`employee_count` BIGINT(21) NOT NULL,
	`permanent_count` BIGINT(21) NOT NULL,
	`contract_count` BIGINT(21) NOT NULL,
	`teaching_staff_count` BIGINT(21) NOT NULL,
	`admin_staff_count` BIGINT(21) NOT NULL,
	`total_monthly_cost` DECIMAL(32,2) NULL,
	`avg_salary_per_employee` DECIMAL(14,6) NULL,
	`total_base_salaries` DECIMAL(32,2) NULL,
	`total_family_allowances` DECIMAL(32,2) NULL,
	`total_research_bonuses` DECIMAL(32,2) NULL,
	`total_library_bonuses` DECIMAL(32,2) NULL
) ENGINE=MyISAM;

-- Dumping structure for view hy360_2025.vw_employee_current_salary
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `vw_employee_current_salary` (
	`employee_id` INT(11) NOT NULL,
	`full_name` VARCHAR(101) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`first_name` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`last_name` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`marital_status` ENUM('single','married') NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`children_count` INT(11) NULL,
	`hire_date` DATE NOT NULL,
	`years_of_service` BIGINT(21) NULL,
	`type_of_contract` ENUM('permanent','contract') NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`staff_category` ENUM('administrative','teaching') NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`phone` VARCHAR(20) NULL COLLATE 'utf8mb4_unicode_ci',
	`address` VARCHAR(200) NULL COLLATE 'utf8mb4_unicode_ci',
	`bank_account` VARCHAR(40) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`bank_name` VARCHAR(50) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`department_name` VARCHAR(100) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`salary_category` VARCHAR(60) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`current_base_salary` DECIMAL(10,2) NULL,
	`yearly_increment_percentage` DECIMAL(4,2) NOT NULL,
	`research_bonus` DECIMAL(10,2) NULL,
	`library_bonus` DECIMAL(10,2) NULL,
	`is_active` TINYINT(1) NULL,
	`termination_date` DATE NULL,
	`last_salary_paid` DECIMAL(10,2) NULL,
	`last_payment_date` DATE NULL
) ENGINE=MyISAM;

-- Dumping structure for view hy360_2025.vw_employee_payroll_history
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `vw_employee_payroll_history` (
	`payroll_id` INT(11) NULL,
	`employee_id` INT(11) NULL,
	`employee_name` VARCHAR(101) NULL COLLATE 'utf8mb4_unicode_ci',
	`staff_category` ENUM('administrative','teaching') NULL COLLATE 'utf8mb4_unicode_ci',
	`type_of_contract` ENUM('permanent','contract') NULL COLLATE 'utf8mb4_unicode_ci',
	`department_name` VARCHAR(100) NULL COLLATE 'utf8mb4_unicode_ci',
	`date_paid` DATE NULL,
	`payment_year` INT(11) NULL,
	`payment_month` INT(11) NULL,
	`base_amount` DECIMAL(10,2) NULL,
	`years_increment` DECIMAL(10,2) NULL,
	`family_allowance` DECIMAL(10,2) NULL,
	`research_bonus` DECIMAL(10,2) NULL,
	`library_bonus` DECIMAL(10,2) NULL,
	`total_amount` DECIMAL(10,2) NULL,
	`previous_month_salary` DECIMAL(10,2) NULL,
	`salary_change` DECIMAL(11,2) NULL,
	`cumulative_earnings` DECIMAL(32,2) NULL,
	`payment_rank` BIGINT(21) NOT NULL
) ENGINE=MyISAM;

-- Dumping structure for view hy360_2025.vw_payroll_summary
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `vw_payroll_summary` (
	`payment_year` INT(11) NOT NULL,
	`payment_month` INT(11) NOT NULL,
	`payment_period` VARCHAR(14) NOT NULL COLLATE 'utf8mb4_general_ci',
	`staff_category` ENUM('administrative','teaching') NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`type_of_contract` ENUM('permanent','contract') NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`category_name` VARCHAR(60) NOT NULL COLLATE 'utf8mb4_unicode_ci',
	`employee_count` BIGINT(21) NOT NULL,
	`total_base_salary` DECIMAL(32,2) NULL,
	`total_years_increment` DECIMAL(32,2) NULL,
	`total_family_allowance` DECIMAL(32,2) NULL,
	`total_research_bonus` DECIMAL(32,2) NULL,
	`total_library_bonus` DECIMAL(32,2) NULL,
	`total_payroll` DECIMAL(32,2) NULL,
	`average_salary` DECIMAL(14,6) NULL,
	`min_salary` DECIMAL(10,2) NULL,
	`max_salary` DECIMAL(10,2) NULL
) ENGINE=MyISAM;

-- Dumping structure for trigger hy360_2025.auto_set_payment_month_year
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER auto_set_payment_month_year
BEFORE INSERT ON PayrollRecord
FOR EACH ROW
BEGIN
    SET NEW.payment_month = MONTH(NEW.date_paid);
    SET NEW.payment_year = YEAR(NEW.date_paid);
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger hy360_2025.prevent_contract_for_permanent
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER prevent_contract_for_permanent
BEFORE INSERT ON Contract
FOR EACH ROW
BEGIN
    DECLARE v_type_of_contract ENUM('permanent','contract');
    
    SELECT type_of_contract INTO v_type_of_contract
    FROM Employee
    WHERE employee_id = NEW.employee_id;
    
    IF v_type_of_contract = 'permanent' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Permanent employees cannot have contracts';
    END IF;
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger hy360_2025.validate_contract_dates
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER validate_contract_dates
BEFORE INSERT ON Contract
FOR EACH ROW
BEGIN
    IF DAY(NEW.start_date) != 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Contract start date must be the first day of the month';
    END IF;
    
    IF NEW.end_date <= NEW.start_date THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Contract end date must be after start date';
    END IF;
    
    IF NEW.base_salary <= 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Contract base salary must be positive';
    END IF;
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger hy360_2025.validate_hire_date_before_insert
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER validate_hire_date_before_insert
BEFORE INSERT ON Employee
FOR EACH ROW
BEGIN
    IF DAY(NEW.hire_date) != 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Hire date must be the first day of the month';
    END IF;
    
    -- Ensure children_count is not negative
    IF NEW.children_count < 0 THEN
        SET NEW.children_count = 0;
    END IF;
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger hy360_2025.validate_payroll_date
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER validate_payroll_date
BEFORE INSERT ON PayrollRecord
FOR EACH ROW
BEGIN
    IF NEW.date_paid != LAST_DAY(NEW.date_paid) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Payroll date must be the last day of the month';
    END IF;
    
    IF NEW.total_amount < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Total payroll amount cannot be negative';
    END IF;
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger hy360_2025.validate_salary_increase
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER validate_salary_increase
BEFORE UPDATE ON SalaryCategory
FOR EACH ROW
BEGIN
    IF NEW.base_salary < OLD.base_salary THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Base salary reduction is not allowed';
    END IF;
    
    IF NEW.research_bonus < OLD.research_bonus THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Research bonus reduction is not allowed';
    END IF;
    
    IF NEW.library_bonus < OLD.library_bonus THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Library bonus reduction is not allowed';
    END IF;
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger hy360_2025.validate_termination_date
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
DELIMITER //
CREATE TRIGGER validate_termination_date
BEFORE UPDATE ON Employee
FOR EACH ROW
BEGIN
    IF NEW.termination_date IS NOT NULL AND OLD.termination_date IS NULL THEN
        IF NEW.termination_date != LAST_DAY(NEW.termination_date) THEN
            SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Termination date must be the last day of the month';
        END IF;
    END IF;
END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for view hy360_2025.vw_active_contracts
-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `vw_active_contracts`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `vw_active_contracts` AS SELECT 
    c.contract_id,
    c.employee_id,
    CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
    e.staff_category,
    d.department_name,
    c.start_date,
    c.end_date,
    DATEDIFF(c.end_date, CURDATE()) AS days_until_expiration,
    CASE 
        WHEN DATEDIFF(c.end_date, CURDATE()) < 0 THEN 'EXPIRED'
        WHEN DATEDIFF(c.end_date, CURDATE()) <= 30 THEN 'EXPIRING SOON'
        WHEN DATEDIFF(c.end_date, CURDATE()) <= 90 THEN 'EXPIRING IN 3 MONTHS'
        ELSE 'ACTIVE'
    END AS contract_status,
    c.base_salary,
    TIMESTAMPDIFF(MONTH, c.start_date, c.end_date) AS contract_duration_months,
    c.base_salary * TIMESTAMPDIFF(MONTH, c.start_date, c.end_date) AS total_contract_value,
    e.phone,
    e.bank_account,
    e.bank_name
FROM Contract c
JOIN Employee e ON c.employee_id = e.employee_id
JOIN Department d ON e.department_id = d.department_id
WHERE c.is_active = TRUE
  AND e.is_active = TRUE ;

-- Dumping structure for view hy360_2025.vw_department_costs
-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `vw_department_costs`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `vw_department_costs` AS SELECT 
    d.department_id,
    d.department_name,
    pr.payment_year,
    pr.payment_month,
    COUNT(DISTINCT e.employee_id) AS employee_count,
    COUNT(DISTINCT CASE WHEN e.type_of_contract = 'permanent' THEN e.employee_id END) AS permanent_count,
    COUNT(DISTINCT CASE WHEN e.type_of_contract = 'contract' THEN e.employee_id END) AS contract_count,
    COUNT(DISTINCT CASE WHEN e.staff_category = 'teaching' THEN e.employee_id END) AS teaching_staff_count,
    COUNT(DISTINCT CASE WHEN e.staff_category = 'administrative' THEN e.employee_id END) AS admin_staff_count,
    SUM(pr.total_amount) AS total_monthly_cost,
    AVG(pr.total_amount) AS avg_salary_per_employee,
    SUM(pr.base_amount) AS total_base_salaries,
    SUM(pr.family_allowance) AS total_family_allowances,
    SUM(pr.research_bonus) AS total_research_bonuses,
    SUM(pr.library_bonus) AS total_library_bonuses
FROM Department d
JOIN Employee e ON d.department_id = e.department_id
LEFT JOIN PayrollRecord pr ON e.employee_id = pr.employee_id
WHERE e.is_active = TRUE
GROUP BY 
    d.department_id,
    d.department_name,
    pr.payment_year,
    pr.payment_month ;

-- Dumping structure for view hy360_2025.vw_employee_current_salary
-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `vw_employee_current_salary`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `vw_employee_current_salary` AS SELECT 
    e.employee_id,
    CONCAT(e.first_name, ' ', e.last_name) AS full_name,
    e.first_name,
    e.last_name,
    e.marital_status,
    e.children_count,
    e.hire_date,
    TIMESTAMPDIFF(YEAR, e.hire_date, CURDATE()) AS years_of_service,
    e.type_of_contract,
    e.staff_category,
    e.phone,
    e.address,
    e.bank_account,
    e.bank_name,
    d.department_name,
    sc.category_name AS salary_category,
    CASE 
        WHEN e.type_of_contract = 'permanent' THEN sc.base_salary
        WHEN e.type_of_contract = 'contract' THEN 
            COALESCE((SELECT base_salary FROM Contract 
                      WHERE employee_id = e.employee_id 
                      AND CURDATE() BETWEEN start_date AND end_date 
                      AND is_active = TRUE 
                      LIMIT 1), sc.base_salary)
        ELSE sc.base_salary
    END AS current_base_salary,
    sc.yearly_increment_percentage,
    sc.research_bonus,
    sc.library_bonus,
    e.is_active,
    e.termination_date,
    -- Latest payroll information
    (SELECT total_amount FROM PayrollRecord 
     WHERE employee_id = e.employee_id 
     ORDER BY date_paid DESC LIMIT 1) AS last_salary_paid,
    (SELECT date_paid FROM PayrollRecord 
     WHERE employee_id = e.employee_id 
     ORDER BY date_paid DESC LIMIT 1) AS last_payment_date
FROM Employee e
JOIN Department d ON e.department_id = d.department_id
JOIN SalaryCategory sc ON e.category_id = sc.category_id ;

-- Dumping structure for view hy360_2025.vw_employee_payroll_history
-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `vw_employee_payroll_history`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `vw_employee_payroll_history` AS SELECT 
    pr.payroll_id,
    e.employee_id,
    CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
    e.staff_category,
    e.type_of_contract,
    d.department_name,
    pr.date_paid,
    pr.payment_year,
    pr.payment_month,
    pr.base_amount,
    pr.years_increment,
    pr.family_allowance,
    pr.research_bonus,
    pr.library_bonus,
    pr.total_amount,
    -- Calculate month-over-month change
    LAG(pr.total_amount) OVER (PARTITION BY e.employee_id ORDER BY pr.date_paid) AS previous_month_salary,
    pr.total_amount - LAG(pr.total_amount) OVER (PARTITION BY e.employee_id ORDER BY pr.date_paid) AS salary_change,
    -- Running total
    SUM(pr.total_amount) OVER (PARTITION BY e.employee_id ORDER BY pr.date_paid) AS cumulative_earnings,
    -- Ranking
    ROW_NUMBER() OVER (PARTITION BY e.employee_id ORDER BY pr.date_paid DESC) AS payment_rank
FROM PayrollRecord pr
JOIN Employee e ON pr.employee_id = e.employee_id
JOIN Department d ON e.department_id = d.department_id ;

-- Dumping structure for view hy360_2025.vw_payroll_summary
-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `vw_payroll_summary`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `vw_payroll_summary` AS SELECT 
    pr.payment_year,
    pr.payment_month,
    CONCAT(pr.payment_year, '-', LPAD(pr.payment_month, 2, '0')) AS payment_period,
    e.staff_category,
    e.type_of_contract,
    sc.category_name,
    COUNT(DISTINCT pr.employee_id) AS employee_count,
    SUM(pr.base_amount) AS total_base_salary,
    SUM(pr.years_increment) AS total_years_increment,
    SUM(pr.family_allowance) AS total_family_allowance,
    SUM(pr.research_bonus) AS total_research_bonus,
    SUM(pr.library_bonus) AS total_library_bonus,
    SUM(pr.total_amount) AS total_payroll,
    AVG(pr.total_amount) AS average_salary,
    MIN(pr.total_amount) AS min_salary,
    MAX(pr.total_amount) AS max_salary
FROM PayrollRecord pr
JOIN Employee e ON pr.employee_id = e.employee_id
JOIN SalaryCategory sc ON e.category_id = sc.category_id
GROUP BY 
    pr.payment_year,
    pr.payment_month,
    e.staff_category,
    e.type_of_contract,
    sc.category_name ;

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
