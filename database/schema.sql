-- School Admissions schema (MySQL 8.0.16+; CHECK constraints need 8.0.16 or later)
-- Re-runnable: drops everything first, children before parents.
DROP TRIGGER IF EXISTS takes_score_check_ins;
DROP TRIGGER IF EXISTS takes_score_check_upd;
DROP TABLE IF EXISTS status_history, takes, application, address, applicant, staff_user, program, test_type;

-- Each test has its own valid score range and intended degree level.
CREATE TABLE test_type (
  test_type_id INT AUTO_INCREMENT PRIMARY KEY,
  test_name    VARCHAR(20) NOT NULL UNIQUE,
  min_score    SMALLINT NOT NULL,
  max_score    SMALLINT NOT NULL,
  level        ENUM('UG','GR','ANY') NOT NULL DEFAULT 'ANY',
  CONSTRAINT chk_test_range CHECK (min_score < max_score)
);

-- Programs identify the department, degree level, and degree type.
CREATE TABLE program (
  program_id   INT AUTO_INCREMENT PRIMARY KEY,
  program_name VARCHAR(100) NOT NULL,
  department   VARCHAR(100) NOT NULL,
  degree_level ENUM('UG','GR') NOT NULL,
  degree_type  VARCHAR(10) NOT NULL,
  CONSTRAINT uq_program UNIQUE (program_name, degree_type),
  INDEX idx_program_level (degree_level)
);

-- Staff accounts store password hashes and a staff or admin role.
CREATE TABLE staff_user (
  staff_id      INT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(30) NOT NULL UNIQUE,
  password_hash CHAR(60) NOT NULL,
  first_name    VARCHAR(50) NOT NULL,
  last_name     VARCHAR(50) NOT NULL,
  role          ENUM('staff','admin') NOT NULL DEFAULT 'staff'
);

-- Each applicant has one unique email address.
CREATE TABLE applicant (
  applicant_id     INT AUTO_INCREMENT PRIMARY KEY,
  first_name       VARCHAR(50) NOT NULL,
  last_name        VARCHAR(50) NOT NULL,
  email            VARCHAR(100) NOT NULL UNIQUE,
  phone            VARCHAR(20),
  date_of_birth    DATE,
  is_international BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX idx_applicant_name (last_name, first_name)
);

-- An applicant can have multiple addresses; deleting the applicant removes them.
CREATE TABLE address (
  address_id   INT AUTO_INCREMENT PRIMARY KEY,
  applicant_id INT NOT NULL,
  street       VARCHAR(100) NOT NULL,
  city         VARCHAR(50) NOT NULL,
  state_region VARCHAR(50),
  postal_code  VARCHAR(10),
  country      VARCHAR(50) NOT NULL DEFAULT 'USA',
  CONSTRAINT fk_address_applicant FOREIGN KEY (applicant_id)
    REFERENCES applicant (applicant_id) ON DELETE CASCADE
);

-- An applicant can apply to a program once per year and term.
CREATE TABLE application (
  application_id INT AUTO_INCREMENT PRIMARY KEY,
  applicant_id   INT NOT NULL,
  program_id     INT NOT NULL,
  apply_year     SMALLINT NOT NULL,
  term           ENUM('Fall','Spring','Summer') NOT NULL,
  submitted_on   DATE NOT NULL,
  status         ENUM('pending','accept','reject') NOT NULL DEFAULT 'pending',
  CONSTRAINT chk_apply_year CHECK (apply_year BETWEEN 2000 AND 2100),
  CONSTRAINT uq_application UNIQUE (applicant_id, program_id, apply_year, term),
  CONSTRAINT fk_application_applicant FOREIGN KEY (applicant_id)
    REFERENCES applicant (applicant_id) ON DELETE CASCADE,
  CONSTRAINT fk_application_program FOREIGN KEY (program_id)
    REFERENCES program (program_id),
  INDEX idx_application_year (apply_year),
  INDEX idx_application_status (status)
);

-- "takes" relationship set: applicant x test_type, with score and test_date
CREATE TABLE takes (
  applicant_id INT NOT NULL,
  test_type_id INT NOT NULL,
  test_date    DATE NOT NULL,
  score        SMALLINT NOT NULL,
  PRIMARY KEY (applicant_id, test_type_id, test_date),
  CONSTRAINT fk_takes_applicant FOREIGN KEY (applicant_id)
    REFERENCES applicant (applicant_id) ON DELETE CASCADE,
  CONSTRAINT fk_takes_test_type FOREIGN KEY (test_type_id)
    REFERENCES test_type (test_type_id)
);

-- Weak entity: identified by its application + changed_at (partial key)
CREATE TABLE status_history (
  application_id INT NOT NULL,
  changed_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  changed_by     INT NOT NULL,
  old_status     ENUM('pending','accept','reject'),
  new_status     ENUM('pending','accept','reject') NOT NULL,
  note           VARCHAR(255),
  PRIMARY KEY (application_id, changed_at),
  CONSTRAINT fk_history_application FOREIGN KEY (application_id)
    REFERENCES application (application_id) ON DELETE CASCADE,
  CONSTRAINT fk_history_staff FOREIGN KEY (changed_by)
    REFERENCES staff_user (staff_id)
);

-- Score must fall inside that test's range (a CHECK can't look at another table)
DELIMITER $$
CREATE TRIGGER takes_score_check_ins BEFORE INSERT ON takes FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM test_type t WHERE t.test_type_id = NEW.test_type_id
                 AND NEW.score BETWEEN t.min_score AND t.max_score) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Score is outside the allowed range for this test.';
  END IF;
END$$
CREATE TRIGGER takes_score_check_upd BEFORE UPDATE ON takes FOR EACH ROW
BEGIN
  IF NOT EXISTS (SELECT 1 FROM test_type t WHERE t.test_type_id = NEW.test_type_id
                 AND NEW.score BETWEEN t.min_score AND t.max_score) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Score is outside the allowed range for this test.';
  END IF;
END$$
DELIMITER ;
