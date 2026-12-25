CREATE DATABASE IF NOT EXISTS TPDb;
USE TPDb;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    admin BOOLEAN NOT NULL,
    male BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    date DATE NOT NULL,
    capacity INT NOT NULL,
    timestamp DATETIME NOT NULL,
    locked BOOLEAN NOT NULL DEFAULT 0,
    mixed BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS event_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL,
    eventId INT NOT NULL,
    comment VARCHAR(2048),
    state INT NOT NULL,
    timestamp DATETIME NULL,
    UNIQUE KEY unique_user_event (userId, eventId),
    CONSTRAINT FK_EVENT_USERS FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT FK_USER_EVENTS FOREIGN KEY (eventId) REFERENCES events(id) ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE TABLE IF NOT EXISTS event_guests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    event_id INT NOT NULL,
    male BOOLEAN NOT NULL DEFAULT 1,
    first_name VARCHAR(255) NOT NULL,
    last_name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    handicap DECIMAL(4,1),
    comment VARCHAR(2048),
    timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_GUEST_EVENT FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS male BOOLEAN NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS rfeg VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS member_number VARCHAR(255) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS mixed BOOLEAN NOT NULL DEFAULT 1;
ALTER TABLE event_guests ADD COLUMN IF NOT EXISTS male BOOLEAN NOT NULL DEFAULT 1;
ALTER TABLE event_guests MODIFY COLUMN IF EXISTS email VARCHAR(255) NULL;
ALTER TABLE event_guests MODIFY COLUMN IF EXISTS handicap DECIMAL(4,1) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS description TEXT NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS price_members VARCHAR(100) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS price_guests VARCHAR(100) NULL;
ALTER TABLE events MODIFY COLUMN price_members VARCHAR(100) NULL;
ALTER TABLE events MODIFY COLUMN price_guests VARCHAR(100) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS registration_close DATETIME NULL;
-- Limited carts: events.carts NULL = the tournament offers none, event_users.cart = the member holds one (waitlist too)
ALTER TABLE events ADD COLUMN IF NOT EXISTS carts INT NULL;
ALTER TABLE event_users ADD COLUMN IF NOT EXISTS cart BOOLEAN NOT NULL DEFAULT 0;
-- Amigos flavour fields (unused by El Faro): phone and handicap admin-only, prio = waitlist priority (lower first)
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(255) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS handicap DECIMAL(4,1) NULL;
ALTER TABLE users MODIFY COLUMN handicap DECIMAL(4,1) NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS prio INT NULL;
-- Role "Kommentare lesen": sees everyone's registration comments on the tournament page
ALTER TABLE users ADD COLUMN IF NOT EXISTS comment_reader BOOLEAN NOT NULL DEFAULT 0;
-- Older databases (the Amigos app) lack the key the registration upsert relies on.
-- Without it a reload or double click registered a member twice: keep each member's earliest registration
-- per tournament (it holds their place) and remove the later copies, else adding the key fails.
-- Does nothing once the key exists.
DELETE later FROM event_users AS later
JOIN event_users AS earlier ON earlier.userId = later.userId AND earlier.eventId = later.eventId AND earlier.id < later.id;
ALTER TABLE event_users ADD UNIQUE KEY IF NOT EXISTS unique_user_event (userId, eventId);

CREATE TABLE IF NOT EXISTS social_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tournamentId INT NULL,
    name VARCHAR(255) NOT NULL,
    date DATE NOT NULL,
    description TEXT NULL,
    registration_close DATETIME NULL,
    locked BOOLEAN NOT NULL DEFAULT 0,
    timestamp DATETIME NOT NULL,
    CONSTRAINT FK_SOCIAL_TOURNAMENT FOREIGN KEY (tournamentId) REFERENCES events(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS social_menus (
    id INT AUTO_INCREMENT PRIMARY KEY,
    socialEventId INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    CONSTRAINT FK_MENU_SOCIAL FOREIGN KEY (socialEventId) REFERENCES social_events(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS social_tables (
    id INT AUTO_INCREMENT PRIMARY KEY,
    socialEventId INT NOT NULL,
    number INT NOT NULL,
    capacity INT NOT NULL,
    CONSTRAINT FK_TABLE_SOCIAL FOREIGN KEY (socialEventId) REFERENCES social_events(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS social_registrations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    socialEventId INT NOT NULL,
    userId INT NULL,
    firstName VARCHAR(255) NULL,
    lastName VARCHAR(255) NULL,
    email VARCHAR(255) NULL,
    tableId INT NULL,
    menuId INT NULL,
    timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_SREG_EVENT FOREIGN KEY (socialEventId) REFERENCES social_events(id) ON DELETE CASCADE,
    CONSTRAINT FK_SREG_USER FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT FK_SREG_TABLE FOREIGN KEY (tableId) REFERENCES social_tables(id) ON DELETE SET NULL,
    CONSTRAINT FK_SREG_MENU FOREIGN KEY (menuId) REFERENCES social_menus(id)
);

ALTER TABLE social_registrations MODIFY COLUMN IF EXISTS menuId INT NULL;
-- Guests a member brought: they go away with the member's registration (and with the user)
ALTER TABLE social_registrations ADD COLUMN IF NOT EXISTS guestOfUserId INT NULL;
ALTER TABLE social_registrations ADD CONSTRAINT FK_SREG_GUEST_OF FOREIGN KEY IF NOT EXISTS (guestOfUserId) REFERENCES users(id) ON DELETE CASCADE;
-- Photos of the tournament on the club site: a link the admin pastes (the club's gallery URLs carry no date, 2026-12)
ALTER TABLE events ADD COLUMN IF NOT EXISTS photos_url VARCHAR(500) NULL;
-- Birdie pool (El Faro, 2026-12): which holes count (3 / 4 / 5 = par 3 / 4 / 5 holes, NULL = no pool) and who joined
ALTER TABLE events ADD COLUMN IF NOT EXISTS birdie_par TINYINT NULL;
ALTER TABLE event_users ADD COLUMN IF NOT EXISTS birdie_pool BOOLEAN NOT NULL DEFAULT 0;
ALTER TABLE event_guests ADD COLUMN IF NOT EXISTS birdie_pool BOOLEAN NOT NULL DEFAULT 0;
-- Starters (Vorspeisen, 2026-12): social_menus rows with course 'starter' (main dishes keep 'main'), chosen per registration
ALTER TABLE social_menus ADD COLUMN IF NOT EXISTS course VARCHAR(10) NOT NULL DEFAULT 'main';
ALTER TABLE social_registrations ADD COLUMN IF NOT EXISTS starterId INT NULL;
ALTER TABLE social_registrations ADD CONSTRAINT FK_SREG_STARTER FOREIGN KEY IF NOT EXISTS (starterId) REFERENCES social_menus(id);
-- "Angemeldet bleiben": one row per device (selector in the cookie, SHA-256 of the secret here), gone with the user
CREATE TABLE IF NOT EXISTS remember_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    selector CHAR(24) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_selector (selector),
    CONSTRAINT FK_REMEMBER_USER FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Tournament facts as fields instead of description text (El Faro): start ("9:32" or "9:16-9:48 und 11:32-11:48"),
-- golf course, and whether it counts for the handicap (all tournaments so far did, so 1 for existing rows)
ALTER TABLE events ADD COLUMN IF NOT EXISTS start_time VARCHAR(100) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS location VARCHAR(255) NULL;
ALTER TABLE events ADD COLUMN IF NOT EXISTS handicap_relevant BOOLEAN NOT NULL DEFAULT 1;
