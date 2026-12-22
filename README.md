# Pocket Cocktail Club 
**Your pocket guide to better drinks, whether you're ordering at the bar or mixing at home.**

<p align="center">
<img src="screenshots/app-preview.png" alt="Pocket Cocktail Club Preview" width="1000">
</p>

**Pocket Cocktail Club** is a full-stack web application built with **Java Spring Boot**, **PostgreSQL** and **JavaScript**.

Choosing a drink shouldn't be a guessing game—this app solves two everyday cocktail dilemmas:
- **At the Bar:** Unsure what to order or what goes into a *New York Sour*? Look up recipes in seconds or filter by base spirit, sweetness, and spirit-forward intensity to match your taste.
- **At Home:** Mixing for yourself or friends? Follow step-by-step instructions, filter by ingredients you already have on hand, and scale measurements automatically with the serving calculator.

⚠️ **Note:** This project is currently a Work in Progress.

---

## ✨ Key Features & User Guide
- **Search & Categories:** Filter recipes by name, base spirit, or categories (such as *Classic*, *Sour*, or *Martini*).
- **Ingredient Filter:** Enter available ingredients (separated by `,`) to find recipes you can make with what you have.
- **Modular Flavor Compass:** Filter drinks by **Base Spirit**, **Sweetness (-5 to +5)**, and **Spirit Forward (1 to 5)**. Each filter works independently on its own or in any combination to pinpoint your exact taste profile.
- **Dynamic Serving Calculator:** Adjust the number of drinks in the recipe view to automatically scale ingredient measurements.
- **Surprise Me:** Generates a random recipe recommendation when you want inspiration.

---

## 🛠️ Tech Stack
* **Backend:** Java 25 & Spring Boot (Spring Web, Spring Data JPA)
* **Database:** PostgreSQL
* **Frontend:** HTML5, CSS3, Vanilla JavaScript
* **DevOps:** Docker, Docker Compose, GitHub Actions (CI/CD)

## 📋 Requirements

* **Docker & Docker Desktop:** Recommended (runs the application and database in containers)
* **Alternative (Manual Setup):** JDK 25, PostgreSQL, and Maven.

---

## 🚀 Installation & setup
Get the club running in three simple steps:

### 1. Clone and Enter
```bash
git clone https://github.com/eeebbaandersson/pocket-cocktail-club.git
cd pocket-cocktail-club # <-- Make sure you are inside the project folder 
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Fill in the required values in `.env` (especially `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` for MinIO and the application).


### 3. Launch with Docker ⚡️
```bash
docker compose up --build
```
* **Application:** http://localhost:8080
* **Note:** Database setup, MinIO bucket initialization, and initial drink data import (from `drink_data.json`) are handled automatically.

---

## 📦 Alternative Setup & CI/CD
<details>
<summary><b>Pull Pre-built Image (GHCR)</b></summary>
Every GitHub Release automatically pushes an image to the registry:

```bash
docker pull ghcr.io/eeebbaandersson/drink-api:latest
```
</details>


<details>
<summary><b>Manual IDE Execution</b></summary>

Start Database: Run only the database container: 
```bash
docker compose up db
```

Configuration: Verify settings in `application.properties` (Defaults: `postgres`/ `root` against `localhost:5432/cocktail_db`)

Run Application: Launch `DrinkApiApplication` in your IDE or via terminal:

```bash
./mvnw spring-boot:run
```
</details>


## 🛠️ Data & Automation
* **Schema Management:** Hibernate `ddl-auto=update` handles database tables automatically.
* **Data Initialization:** Initial cocktail data is imported from `src/main/resources/drink_data.json` on first startup.
* **Execution:** Manual execution of SQL scripts is not required.
