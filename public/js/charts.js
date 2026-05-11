'use strict';

// =================================================================
// Security ERP — Chart Utilities (Chart.js Wrapper)
// =================================================================

var Charts = {
  instances: {},
  defaultColors: {
    primary: 'rgba(15,52,96,0.8)',
    accent: 'rgba(233,69,96,0.8)',
    success: 'rgba(39,174,96,0.8)',
    warning: 'rgba(243,156,18,0.8)',
    danger: 'rgba(231,76,60,0.8)',
    info: 'rgba(52,152,219,0.8)',
    purple: 'rgba(155,89,182,0.8)',
    teal: 'rgba(26,188,156,0.8)'
  },

  palette: [
    'rgba(233,69,96,0.8)',
    'rgba(52,152,219,0.8)',
    'rgba(39,174,96,0.8)',
    'rgba(243,156,18,0.8)',
    'rgba(155,89,182,0.8)',
    'rgba(26,188,156,0.8)',
    'rgba(231,76,60,0.8)',
    'rgba(15,52,96,0.8)'
  ],

  // --- Create bar chart ---
  bar: function(canvasId, labels, datasets, options) {
    return this.createChart(canvasId, 'bar', labels, datasets, options);
  },

  // --- Create line chart ---
  line: function(canvasId, labels, datasets, options) {
    return this.createChart(canvasId, 'line', labels, datasets, options);
  },

  // --- Create doughnut chart ---
  doughnut: function(canvasId, labels, data, options) {
    var self = this;
    var colors = data.map(function(_, i) { return self.palette[i % self.palette.length]; });

    return this.createChartRaw(canvasId, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: colors,
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: Object.assign({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true, font: { size: 12 } } }
        },
        cutout: '65%'
      }, options || {})
    });
  },

  // --- Create pie chart ---
  pie: function(canvasId, labels, data, options) {
    var self = this;
    var colors = data.map(function(_, i) { return self.palette[i % self.palette.length]; });

    return this.createChartRaw(canvasId, {
      type: 'pie',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: colors,
          borderWidth: 2,
          borderColor: '#fff'
        }]
      },
      options: Object.assign({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true, font: { size: 12 } } }
        }
      }, options || {})
    });
  },

  // --- Create stacked bar ---
  stackedBar: function(canvasId, labels, datasets, options) {
    var opts = Object.assign({
      scales: {
        x: { stacked: true },
        y: { stacked: true, beginAtZero: true }
      }
    }, options || {});
    return this.createChart(canvasId, 'bar', labels, datasets, opts);
  },

  // --- Generic chart creation ---
  createChart: function(canvasId, type, labels, datasets, options) {
    return this.createChartRaw(canvasId, {
      type: type,
      data: {
        labels: labels,
        datasets: datasets
      },
      options: Object.assign({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true, font: { size: 12 } } }
        },
        scales: type !== 'doughnut' && type !== 'pie' ? {
          y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
          x: { grid: { display: false } }
        } : undefined
      }, options || {})
    });
  },

  // --- Create chart from raw config ---
  createChartRaw: function(canvasId, config) {
    if (typeof Chart === 'undefined') {
      console.warn('Chart.js not loaded');
      return null;
    }

    var canvas = document.getElementById(canvasId);
    if (!canvas) {
      console.warn('Canvas not found:', canvasId);
      return null;
    }

    // Destroy existing chart
    if (this.instances[canvasId]) {
      this.instances[canvasId].destroy();
    }

    var ctx = canvas.getContext('2d');
    var chart = new Chart(ctx, config);
    this.instances[canvasId] = chart;
    return chart;
  },

  // --- Update chart data ---
  update: function(canvasId, labels, datasets) {
    var chart = this.instances[canvasId];
    if (!chart) return;

    chart.data.labels = labels;
    datasets.forEach(function(dataset, i) {
      if (chart.data.datasets[i]) {
        chart.data.datasets[i].data = dataset.data;
        if (dataset.label) chart.data.datasets[i].label = dataset.label;
      }
    });
    chart.update();
  },

  // --- Destroy chart ---
  destroy: function(canvasId) {
    if (this.instances[canvasId]) {
      this.instances[canvasId].destroy();
      delete this.instances[canvasId];
    }
  },

  // --- Destroy all charts ---
  destroyAll: function() {
    var self = this;
    Object.keys(self.instances).forEach(function(id) {
      self.instances[id].destroy();
    });
    self.instances = {};
  },

  // --- Create dataset helper ---
  dataset: function(label, data, color, options) {
    return Object.assign({
      label: label,
      data: data,
      backgroundColor: color || this.palette[0],
      borderColor: color || this.palette[0],
      borderWidth: 2,
      borderRadius: 4,
      tension: 0.3
    }, options || {});
  }
};

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
  Charts.destroyAll();
});
