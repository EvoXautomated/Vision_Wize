-- AlterEnum: los lentes se mandan a graduar fuera; entre la venta y «lentes listos» están en el laboratorio.
ALTER TYPE "VisitStatus" ADD VALUE 'lab' BEFORE 'ready';
