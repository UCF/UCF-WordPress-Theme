<?php
$image      = (bool) get_query_var( 'ucfwp_image_behind_nav', false );
$title_elem = ucfwp_get_nav_title_elem();

$menu_container_class = 'collapse navbar-collapse';
if ( ! $image ) {
	$menu_container_class = $menu_container_class . ' align-self-lg-stretch';
}

$menu = wp_nav_menu( array(
	'container'       => 'div',
	'container_class' => $menu_container_class,
	'container_id'    => 'header-menu',
	'depth'           => 2,
	'echo'            => false,
	'fallback_cb'     => 'bs4Navwalker::fallback',
	'menu_class'      => 'nav navbar-nav ms-md-auto',
	'theme_location'  => 'header-menu',
	'walker'          => new bs4Navwalker()
) );
?>

<nav class="navbar navbar-expand-lg navbar-custom<?php echo $image ? ' py-2 py-sm-4 header-gradient' : ' bg-secondary-t-3'; ?>" data-bs-theme="dark" aria-label="Site navigation">
	<div class="container d-flex flex-row flex-nowrap justify-content-between">
		<<?php echo $title_elem; ?> class="mb-0">
			<a class="navbar-brand me-lg-5" href="<?php echo get_home_url(); ?>"><?php echo bloginfo( 'name' ); ?></a>
		</<?php echo $title_elem; ?>>

		<?php if ( $menu ): ?>
		<button class="navbar-toggler ms-auto align-self-start collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#header-menu" aria-controls="header-menu" aria-expanded="false" aria-label="Toggle navigation">
			<span class="navbar-toggler-text">Navigation</span>
			<span class="navbar-toggler-icon"></span>
		</button>

		<?php echo $menu; ?>
		<?php endif; ?>
	</div>
</nav>
