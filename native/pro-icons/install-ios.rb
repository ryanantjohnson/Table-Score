require 'xcodeproj'
require 'fileutils'
project = Xcodeproj::Project.open('ios/App/App.xcodeproj')
app = project.targets.find { |t| t.name == 'App' } or abort 'App target missing'
group = project.main_group.find_subpath('App', false) or abort 'App group missing'
app_dir = 'ios/App/App'
plugin = 'TableRecAppIcon.swift'
FileUtils.cp("pro-icons/#{plugin}", "#{app_dir}/#{plugin}")
existing = Dir.glob("#{app_dir}/*.swift").select { |p| File.read(p).include?('class TableRecBridgeViewController: CAPBridgeViewController') }
if existing.length == 1
  p = existing.first
  s = File.read(p)
  anchor = 'override func capacitorDidLoad() {'
  abort 'Expected existing bridge hook' unless s.scan(anchor).length == 1
  unless s.include?('registerPluginInstance(TableRecAppIconPlugin())')
    File.write(p, s.sub(anchor, anchor + "\n        bridge?.registerPluginInstance(TableRecAppIconPlugin())"))
  end
elsif existing.empty?
  path = "#{app_dir}/Base.lproj/Main.storyboard"
  storyboard = File.read(path)
  controller = 'TableRecIconBridgeViewController.swift'
  unless storyboard.include?('customClass="TableRecIconBridgeViewController"')
    abort 'Unknown storyboard bridge' unless storyboard.scan('customClass="CAPBridgeViewController"').length == 1
    File.write(path,storyboard.sub('customClass="CAPBridgeViewController"','customClass="TableRecIconBridgeViewController"').sub('customModule="Capacitor"','customModule="App"'))
  end
  File.write("#{app_dir}/#{controller}", "import Capacitor\n@objc(TableRecIconBridgeViewController)\nclass TableRecIconBridgeViewController: CAPBridgeViewController {\n override func capacitorDidLoad() { bridge?.registerPluginInstance(TableRecAppIconPlugin()) }\n}\n")
  ref = group.files.find { |f| f.path == controller } || group.new_file(controller)
  app.source_build_phase.add_file_reference(ref, true)
else
  abort 'Ambiguous existing native bridge'
end
ref = group.files.find { |f| f.path == plugin } || group.new_file(plugin)
app.source_build_phase.add_file_reference(ref, true)
app.build_configurations.each do |config|
  config.build_settings['ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES'] = ['AppIconSage','AppIconEspresso','AppIconMidnight']
end
project.save
