const fs           = require('fs');
const browserSync  = require('browser-sync').create();
const gulp         = require('gulp');
const autoprefixer = require('gulp-autoprefixer');
const cleanCSS     = require('gulp-clean-css');
const include      = require('gulp-include');
const eslint       = require('gulp-eslint-new');
const isFixed      = require('gulp-eslint-if-fixed');
const babel        = require('gulp-babel');
const rename       = require('gulp-rename');
const sass         = require('gulp-sass')(require('sass'));
const sassVars     = require('gulp-sass-vars');
const uglify       = require('gulp-uglify');
const merge        = require('merge');
const del          = require('del');


let config = {
  src: {
    scssPath: './src/scss',
    jsPath: './src/js'
  },
  dist: {
    cssPath: './static/css',
    jsPath: './static/js',
    fontPath: './static/fonts'
  },
  devPath: './dev',
  packagesPath: './node_modules',
  packageLock: {},
  sync: false,
  syncTarget: 'http://localhost/'
};

/* eslint-disable no-sync */
if (fs.existsSync('./package-lock.json')) {
  config.packageLock = JSON.parse(fs.readFileSync('./package-lock.json'));
}
if (fs.existsSync('./gulp-config.json')) {
  const overrides = JSON.parse(fs.readFileSync('./gulp-config.json'));
  config = merge(config, overrides);
}
/* eslint-enable no-sync */


//
// Helper functions
//

// Returns the installed version of an npm package, or null if it isn't
// installed. Reads the lockfile's `packages` key, which npm writes in
// lockfile v2 and v3 (the older `dependencies` key is gone in v3).
// Optional dependencies, like Font Awesome Pro, appear in the lockfile even
// when they could not be installed, so we also check node_modules.
function getPackageVersion(name) {
  const lockEntry = (config.packageLock.packages || {})[`node_modules/${name}`];
  /* eslint-disable-next-line no-sync */
  if (!lockEntry || !fs.existsSync(`${config.packagesPath}/${name}`)) {
    return null;
  }
  return lockEntry.version || null;
}

function getFA6Version() {
  return getPackageVersion('@fortawesome/fontawesome-pro');
}

function getFA5Version() {
  return getPackageVersion('@fortawesome/fontawesome-free');
}

// Base SCSS linting function
// NOTE: see linter rules and excluded files in .stylelintrc.json
async function lintSCSS(src) {
  const stylelint = (await import('stylelint')).default;
  const result = await stylelint.lint({
    files: src,
    formatter: 'string'
  });

  if (result.report) {
    console.log(result.report); // eslint-disable-line no-console
  }

  if (result.errored) {
    throw new Error('Stylelint found errors in SCSS files.');
  }
}

// Base SCSS compile function
function buildCSS(src, dest, vars) {
  dest = dest || config.dist.cssPath;
  vars = vars || {};

  return gulp.src(src)
    .pipe(sassVars(vars))
    .pipe(sass({
      loadPaths: [config.src.scssPath, config.packagesPath],
      // Our dependencies (Bootstrap, Font Awesome) still use `@import` and
      // Sass's global functions. Silence only those known deprecations in
      // dependency code; warnings from our own files still print.
      quietDeps: true,
      silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function']
    })
      .on('error', function (error) {
        sass.logError.call(this, error);
        process.exitCode = 1;
      }))
    .pipe(cleanCSS())
    .pipe(autoprefixer({
      // Supported browsers added in package.json ("browserslist")
      cascade: false
    }))
    .pipe(rename({
      extname: '.min.css'
    }))
    .pipe(gulp.dest(dest));
}

// Base JS linting function (with eslint). Fixes problems in-place.
function lintJS(src, dest) {
  dest = dest || config.src.jsPath;

  return gulp.src(src)
    .pipe(eslint({
      fix: true
    }))
    .pipe(eslint.format())
    .pipe(isFixed(dest));
}

// Base JS compile function
function buildJS(src, dest) {
  dest = dest || config.dist.jsPath;

  return gulp.src(src)
    .pipe(include({
      includePaths: [config.packagesPath, config.src.jsPath]
    }))
    .on('error', console.log) // eslint-disable-line no-console
    .pipe(babel())
    .pipe(uglify())
    .pipe(rename({
      extname: '.min.js'
    }))
    .pipe(gulp.dest(dest));
}

// BrowserSync reload function
function serverReload(done) {
  if (config.sync) {
    browserSync.reload();
  }
  done();
}

// BrowserSync serve function
function serverServe(done) {
  if (config.sync) {
    browserSync.init({
      proxy: {
        target: config.syncTarget
      }
    });
  }
  done();
}


//
// Installation of components/dependencies
//

// Copy Font Awesome 4 files
gulp.task('move-components-fontawesome-4', (done) => {
  gulp.src(`${config.packagesPath}/font-awesome-4/fonts/**/*`)
    .pipe(gulp.dest(`${config.dist.fontPath}/font-awesome-4`));
  done();
});

// Copy Font Awesome 5 files
gulp.task('move-components-fontawesome-5', (done) => {
  // Only replace the committed font files when the package is installed
  const fa5Version = getFA5Version();
  if (fa5Version) {
    del.sync(`${config.dist.fontPath}/font-awesome-5/**/*`);
    gulp.src(`${config.packagesPath}/@fortawesome/fontawesome-free/webfonts/**/*`)
      .pipe(gulp.dest(`${config.dist.fontPath}/font-awesome-5/${fa5Version}`));
  } else {
    console.log('Could not move Font Awesome 5 fonts--version not found');
  }

  done();
});

// Copy Font Awesome 6 files
gulp.task('move-components-fontawesome-6', (done) => {
    // Only replace the committed font files when the package is installed.
    // Font Awesome Pro is an optional dependency that needs a private
    // registry token, so it is often missing from local installs.
    const fa6Version = getFA6Version();
    if(fa6Version){
      del.sync(`${config.dist.fontPath}/font-awesome-6/**/*`);
      gulp.src(`${config.packagesPath}/@fortawesome/fontawesome-pro/webfonts/**/*`)
      .pipe(gulp.dest(`${config.dist.fontPath}/font-awesome-6/${fa6Version}`));
    } else {
      console.log('Could not move Font Awesome 6 fonts--version not found');
    }

    done();
})



// Athena Framework web font processing
gulp.task('move-components-athena-fonts', (done) => {
  gulp.src([`${config.packagesPath}/ucf-athena-framework/dist/fonts/**/*`])
    .pipe(gulp.dest(config.dist.fontPath));
  done();
});

// Copy Athena's v1 compatibility shim as-is. It stays a separate file, not
// part of script.min.js, so sites can switch it off without a rebuild.
gulp.task('move-components-athena-compat-js', () => {
  return gulp.src(`${config.packagesPath}/ucf-athena-framework/dist/js/framework-v1-compat.min.js`)
    .pipe(gulp.dest(config.dist.jsPath));
});

// Run all component-related tasks
gulp.task('components', gulp.parallel(
  'move-components-fontawesome-4',
  'move-components-fontawesome-5',
  'move-components-fontawesome-6',
  'move-components-athena-fonts',
  'move-components-athena-compat-js'
));


//
// CSS
//

// Lint all theme scss files
gulp.task('scss-lint-theme', () => {
  return lintSCSS(`${config.src.scssPath}/*.scss`);
});

// Compile theme stylesheet
gulp.task('scss-build-theme', () => {
  return buildCSS(`${config.src.scssPath}/style.scss`);
});

// Compile the Athena v1 compatibility stylesheet against the theme's variables
gulp.task('scss-build-compat', () => {
  return buildCSS(`${config.src.scssPath}/framework-v1-compat.scss`);
});

// Compile Font Awesome v4 stylesheet
gulp.task('scss-build-fa4', () => {
  return buildCSS(`${config.src.scssPath}/font-awesome-4.scss`);
});

// Compile Font Awesome v5 stylesheet
gulp.task('scss-build-fa5', (done) => {
  const fa5Version = getFA5Version();

  if (!fa5Version) {
    console.log('Could not build Font Awesome 5 CSS--version not found');
    return done();
  }
  return buildCSS(
    `${config.src.scssPath}/font-awesome-5.scss`,
    null,
    {
      'fa-font-path': `../fonts/font-awesome-5/${fa5Version}`
    }
  );
});

// Compile Font Awesome v6 stylesheet
gulp.task('scss-build-fa6', (done) => {
  const fa6Version = getFA6Version();

  if (!fa6Version) {
    console.log('Could not build Font Awesome 6 CSS--version not found');
    return done();
  }
  return buildCSS(
    `${config.src.scssPath}/font-awesome-6.scss`,
    null,
    {
      'fa-font-path': `../fonts/font-awesome-6/${fa6Version}`
    }
  );
});



// All theme css-related tasks
gulp.task('css', gulp.series(
  'scss-lint-theme',
  'scss-build-theme',
  'scss-build-compat',
  'scss-build-fa4',
  'scss-build-fa5',
  'scss-build-fa6'
));


//
// JavaScript
//

// Run eslint on js files in src.jsPath
gulp.task('es-lint-theme', () => {
  return lintJS([`${config.src.jsPath}/*.js`], config.src.jsPath);
});

// Concat and uglify js files through babel
gulp.task('js-build-theme', () => {
  return buildJS(`${config.src.jsPath}/script.js`, config.dist.jsPath);
});

// All js-related tasks
gulp.task('js', gulp.series('es-lint-theme', 'js-build-theme'));


//
// Rerun tasks when files change
//
gulp.task('watch', (done) => {
  serverServe(done);

  gulp.watch(`${config.src.scssPath}/**/*.scss`, gulp.series('css', serverReload));
  gulp.watch(`${config.src.jsPath}/**/*.js`, gulp.series('js', serverReload));
  gulp.watch('./**/*.php', gulp.series(serverReload));
});


//
// Default task
//
gulp.task('default', gulp.series('components', 'css', 'js'));
