# Secure HR Platform

A full-stack Human Resources Management System (HRMS) designed with application security, secure API development, and future Security Operations Center (SOC) integration as core architectural requirements.

The project demonstrates how a modern HR application can be designed, developed, tested, and prepared for security monitoring.

## Project Overview

Secure HR Platform combines:

- Full-Stack Software Engineering
- Secure REST API Development
- Application Security
- Role-Based Access Control (RBAC)
- Secure Authentication and Authorization
- Document Security and Antivirus Scanning
- Security Event Logging and Auditing
- DevSecOps and Infrastructure Security
- SIEM Integration and Detection Engineering (planned)

The objective is to build a realistic HR application while applying security engineering principles throughout its development lifecycle.

## Core Features

### Human Resources Management
- Employee profile management
- Department, position, and site management
- Role-based access to employee information
- HR dashboard and workforce metrics
- Recruitment and onboarding workflows
- Task assignment and tracking

### Secure Document Management
- Employee document uploads
- Document verification and review workflows
- Document folders and access controls
- Document access logging
- Antivirus scanning with ClamAV
- Controlled document downloads

### Authentication and Application Security
- JWT authentication
- HttpOnly refresh-token cookies
- CSRF protection
- Role-Based Access Control (RBAC)
- Department-level access restrictions
- Secure API permissions and validation
- Security event logging
- Auditability of sensitive operations

## Security Architecture

The application follows security principles including:

- **Secure by Design** — security is considered throughout development.
- **Defense in Depth** — multiple security controls protect application resources.
- **Least Privilege** — users receive only the permissions required for their roles.
- **Zero Trust** — access is subject to authentication and authorization checks.
- **Fail Securely** — access is denied when authorization requirements are not satisfied.
- **Assume Breach** — security monitoring and auditability are architectural considerations.
- **Separation of Duties** — responsibilities are distributed according to user roles.
- **Data Minimization** — sensitive information is exposed only when necessary.

The architecture separates users, application services, persistent storage, and security monitoring components through defined trust boundaries.

## Technology Stack

| Layer | Technologies |
|---|---|
| Backend | Python, Django, Django REST Framework |
| Authentication | SimpleJWT |
| API Documentation | drf-spectacular, OpenAPI |
| Database | PostgreSQL |
| Frontend | React, TypeScript, Vite |
| Data Management | TanStack Query |
| Forms and Validation | React Hook Form, Zod |
| Styling | Tailwind CSS |
| Testing | Django Tests, Vitest, React Testing Library |
| Infrastructure | Docker, Docker Compose, Nginx |
| Antivirus | ClamAV |
| Planned SIEM | Elastic Stack, Elasticsearch, Kibana |

## Repository Structure

```text
secure-hr-platform/
├── backend/
│   ├── accounts/
│   ├── config/
│   ├── employees/
│   ├── hr_portal/
│   ├── logs/
│   └── recruitment/
├── frontend/
│   ├── public/
│   └── src/
├── docs/
│   ├── architecture/
│   ├── requirements/
│   ├── security/
│   └── threat-model/
├── deploy/
├── scripts/
├── src/
├── tests/
├── docker-compose.yml
├── requirements.txt
└── README.md
```

## Development and Security Lifecycle

Development follows a security-focused lifecycle:

1. Requirements and security planning
2. Architecture and threat modeling
3. Implementation
4. Automated testing
5. Security validation
6. Code review
7. Integration and deployment
8. Monitoring and continuous improvement

## Testing

### Backend

Run Django tests using the configured database environment:

```bash
DB_HOST=127.0.0.1 DB_PORT=5433 python backend/manage.py test
```

### Frontend

From the `frontend/` directory:

```bash
npx tsc --noEmit
npx vitest run
npm run build
```

### Code Quality

```bash
git diff --check
```

## Project Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation and secure API | Completed |
| 2 | HR core and dashboard | Implemented |
| 3 | Employee, document, and onboarding workflows | Implemented; validation ongoing |
| 4 | SIEM integration and security event pipeline | Planned |
| 5 | Detection engineering and MITRE ATT&CK mapping | Planned |
| 6 | DevSecOps and production deployment | Planned |
| 7 | SOC operations, attack simulations, and portfolio documentation | Planned |

### Planned Security Monitoring

The future SIEM integration will focus on:

- Centralized security event collection
- Elasticsearch-based log ingestion
- Kibana security dashboards
- Detection rules for suspicious activity
- Brute-force and unauthorized-access detection
- Privilege escalation monitoring
- MITRE ATT&CK mapping
- Security alerting and investigation workflows

These capabilities are planned and should not be considered operational until implemented and validated.

## Current Project Status

**Active Development**

The core HR platform, authentication, employee management, document workflows, and security controls have been implemented.

Current priorities include completing validation, integrating the SIEM environment, strengthening detection capabilities, and preparing the application for deployment.

## Author

**Manoucheka PLAISIMOND**

- GitHub: https://github.com/Manou3737
- LinkedIn: https://www.linkedin.com/
- Credly: https://www.credly.com/

---

*This project is developed as a practical demonstration of secure full-stack engineering, application security, and security operations engineering.*
