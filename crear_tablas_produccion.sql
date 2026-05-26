-- =====================================================
-- Script de creación de tablas para producción
-- Ejecutar en phpMyAdmin de cPanel
-- =====================================================

-- Tabla de proyectos
CREATE TABLE IF NOT EXISTS `projects` (
  `id` varchar(64) NOT NULL,
  `title` varchar(255) NOT NULL DEFAULT '',
  `category` varchar(100) NOT NULL DEFAULT '',
  `client` varchar(255) NOT NULL DEFAULT '',
  `description` text,
  `imageUrl` longtext,
  `websiteUrl` text,
  `status` varchar(50) NOT NULL DEFAULT 'Activo',
  `date` varchar(50) DEFAULT NULL,
  `results` longtext,
  `socialLinks` longtext,
  `marketingData` longtext,
  `cloudData` longtext,
  `iconStr` varchar(100) DEFAULT '',
  `color` varchar(255) DEFAULT '',
  `hasModal` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de productos
CREATE TABLE IF NOT EXISTS `products` (
  `id` varchar(64) NOT NULL,
  `name` varchar(255) NOT NULL DEFAULT '',
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `category` varchar(100) NOT NULL DEFAULT '',
  `imageUrl` longtext,
  `description` text,
  `stock` int NOT NULL DEFAULT 0,
  `status` varchar(50) NOT NULL DEFAULT 'Activo',
  `target_audience` varchar(50) NOT NULL DEFAULT 'individual',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de testimonios
CREATE TABLE IF NOT EXISTS `testimonials` (
  `id` varchar(64) NOT NULL,
  `name` varchar(255) NOT NULL DEFAULT '',
  `role` varchar(255) NOT NULL DEFAULT '',
  `text` text,
  `rating` int NOT NULL DEFAULT 5,
  `imageUrl` text,
  `approved` tinyint(1) NOT NULL DEFAULT 0,
  `date` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de usuarios
CREATE TABLE IF NOT EXISTS `users` (
  `id` varchar(64) NOT NULL,
  `email` varchar(255) NOT NULL DEFAULT '',
  `password` varchar(255) NOT NULL DEFAULT '',
  `name` varchar(255) NOT NULL DEFAULT '',
  `role` varchar(50) NOT NULL DEFAULT 'user',
  `avatar` text,
  `status` varchar(50) NOT NULL DEFAULT 'Activo',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
