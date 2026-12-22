const express = require('express');

const authRoutes = require('./authRoutes');
const floorRoutes = require('./floorRoutes');
const tableRoutes = require('./tableRoutes');
const staffRoutes = require('./staffRoutes');
const menuRoutes = require('./menuRoutes');
const customerRoutes = require('./customerRoutes');
const waiterRoutes = require('./waiterRoutes');
const kitchenRoutes = require('./kitchenRoutes');
const adminRoutes = require('./adminRoutes');
const fileRoutes = require('./fileRoutes');
const streamRoutes = require('./streamRoutes');
const sqliteRoutes = require('./sqliteRoutes');
const mongoNativeRoutes = require('./mongoNativeRoutes');
const mongoRoutes = require('./mongoRoutes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/floors', floorRoutes);
router.use('/', tableRoutes);
router.use('/', staffRoutes);
router.use('/', menuRoutes);
router.use('/customer', customerRoutes);
router.use('/waiter', waiterRoutes);
router.use('/kitchen', kitchenRoutes);
router.use('/admin', adminRoutes);
router.use('/files', fileRoutes);
router.use('/streams', streamRoutes);
router.use('/sqlite', sqliteRoutes);
router.use('/mongo/native', mongoNativeRoutes);
router.use('/mongo', mongoRoutes);

module.exports = router;
