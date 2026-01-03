import { Router } from 'express';
import healthRoutes from './health.routes';
import authRoutes from './auth.routes';
import contactsRoutes from './contacts.routes';
import sosRoutes from './sos.routes';
import documentsRoutes from './documents.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/contacts', contactsRoutes);
router.use('/sos', sosRoutes);
router.use('/documents', documentsRoutes);

// Future routes will be added here:
// router.use('/users', userRoutes);
// router.use('/resources', resourceRoutes);
// router.use('/wellbeing', wellbeingRoutes);
// router.use('/chat', chatRoutes);
// router.use('/community', communityRoutes);
// router.use('/finance', financeRoutes);
// router.use('/notifications', notificationRoutes);
// router.use('/admin', adminRoutes);
// router.use('/feedback', feedbackRoutes);

export default router;
