export default class Obstacle extends Phaser.Physics.Arcade.Sprite {

    constructor(scene, x, y, texture, frame) {
        super(scene, x, y, texture, frame);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.setImmovable(true);
        this.body.setAllowGravity(false);
        this.setDepth(3);
        this.refreshBody();
    }

    static create(scene, x, y, texture, frame) {
        return new Obstacle(scene, x, y, texture, frame);
    }
}