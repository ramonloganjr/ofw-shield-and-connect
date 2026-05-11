import { Router } from 'express';
import healthRoutes from './health.routes';
import authRoutes from './auth.routes';
import contactsRoutes from './contacts.routes';
import sosRoutes from './sos.routes';
import documentsRoutes from './documents.routes';
import chatRoutes from './chat.routes';
import wellnessRoutes from './wellness.routes';
import financeRoutes from './finance.routes';
import notificationsRoutes from './notifications.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/contacts', contactsRoutes);
router.use('/sos', sosRoutes);
router.use('/documents', documentsRoutes);
router.use('/chat', chatRoutes);
router.use('/wellness', wellnessRoutes);
router.use('/finance', financeRoutes);
router.use('/notifications', notificationsRoutes);

// Not yet wired (services exist; routes still to be added if needed):
// router.use('/users', userRoutes);
// router.use('/resources', resourceRoutes);
// router.use('/community', communityRoutes);
// router.use('/admin', adminRoutes);
// router.use('/feedback', feedbackRoutes);

export default router;
